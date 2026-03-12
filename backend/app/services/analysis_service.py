from app.models.repository import Repository
from app.models.schemas import (
    ChangeAnalysisRequest,
    ChangeAnalysisResponse,
    ChangedFile,
    CodeReviewResponse,
    ComparedCommit,
)
from app.services.github_service import GitHubService
from app.services.llm_service import GeminiLLMService


class RepositoryAnalysisService:
    def __init__(self, github_access_token: str | None = None) -> None:
        self.github_service = GitHubService(access_token=github_access_token)
        self.llm_service = GeminiLLMService()

    async def analyze_changes(
        self,
        repository: Repository,
        payload: ChangeAnalysisRequest,
    ) -> ChangeAnalysisResponse:
        title = f"Changes for {repository.repo_full_name or repository.repo_name}"
        base_ref = payload.base_ref
        head_ref = payload.head_ref
        pull_request_number = payload.pull_request_number

        if pull_request_number is not None:
            pull_request, comparison = await self._fetch_pull_request_comparison(repository, pull_request_number)
            title = str(pull_request.get("title") or title)
            base_ref = str(pull_request["base"]["ref"])
            head_ref = str(pull_request["head"]["ref"])
        else:
            if not base_ref or not head_ref:
                raise ValueError("Provide base_ref and head_ref, or specify a pull_request_number.")
            comparison = await self.github_service.compare_refs(repository.repository_url, base_ref, head_ref)

        commits = self._build_compared_commits(comparison.get("commits", []))
        files = self._build_changed_files(comparison.get("files", []))
        comparison_context = self._build_comparison_context(
            repository_name=repository.repo_full_name or repository.repo_name,
            base_ref=base_ref or "",
            head_ref=head_ref or "",
            title=title,
            commits=commits,
            files=files,
        )
        summary = await self.llm_service.generate_change_analysis(
            repository_name=repository.repo_full_name or repository.repo_name,
            comparison_context=comparison_context,
        )

        return ChangeAnalysisResponse(
            repository_id=repository.id,
            title=title,
            summary=summary,
            base_ref=base_ref or "",
            head_ref=head_ref or "",
            pull_request_number=pull_request_number,
            commit_count=int(comparison.get("total_commits") or len(commits)),
            commits=commits,
            files=files,
        )

    async def review_pull_request(self, repository: Repository, pull_request_number: int) -> CodeReviewResponse:
        pull_request, comparison = await self._fetch_pull_request_comparison(repository, pull_request_number)
        commits = self._build_compared_commits(comparison.get("commits", []))
        files = self._build_changed_files(comparison.get("files", []))
        review_context = self._build_review_context(
            title=str(pull_request.get("title") or f"Pull request #{pull_request_number}"),
            review_target=f"pull request #{pull_request_number}",
            commits=commits,
            files=files,
        )
        review = await self.llm_service.generate_code_review(
            repository_name=repository.repo_full_name or repository.repo_name,
            review_type=f"pull request #{pull_request_number}",
            review_context=review_context,
        )

        return CodeReviewResponse(
            repository_id=repository.id,
            title=str(pull_request.get("title") or f"Pull request #{pull_request_number}"),
            review=review,
            pull_request_number=pull_request_number,
            files=files,
        )

    async def review_commit(self, repository: Repository, commit_sha: str) -> CodeReviewResponse:
        commit = await self.github_service.fetch_commit(repository.repository_url, commit_sha)
        normalized_commit_sha = str(commit.get("sha") or commit_sha)
        commit_message = str(commit.get("commit", {}).get("message", "")).strip()
        files = self._build_changed_files(commit.get("files", []))
        commits = [
            ComparedCommit(
                sha=normalized_commit_sha,
                message=commit_message,
                author_name=commit.get("commit", {}).get("author", {}).get("name"),
                committed_at=commit.get("commit", {}).get("author", {}).get("date"),
                url=commit.get("html_url"),
            )
        ]
        review_context = self._build_review_context(
            title=commit_message.splitlines()[0] if commit_message else f"Commit {normalized_commit_sha[:8]}",
            review_target=f"commit {normalized_commit_sha[:8]}",
            commits=commits,
            files=files,
        )
        review = await self.llm_service.generate_code_review(
            repository_name=repository.repo_full_name or repository.repo_name,
            review_type=f"commit {normalized_commit_sha[:8]}",
            review_context=review_context,
        )

        return CodeReviewResponse(
            repository_id=repository.id,
            title=commit_message.splitlines()[0] if commit_message else f"Commit {normalized_commit_sha[:8]}",
            review=review,
            commit_sha=normalized_commit_sha,
            files=files,
        )

    async def _fetch_pull_request_comparison(self, repository: Repository, pull_request_number: int) -> tuple[dict, dict]:
        pull_request = await self.github_service.fetch_pull_request(repository.repository_url, pull_request_number)
        comparison = await self.github_service.compare_refs(
            repository.repository_url,
            str(pull_request["base"]["sha"]),
            str(pull_request["head"]["sha"]),
        )
        return pull_request, comparison

    def _build_compared_commits(self, commits_payload: list[dict]) -> list[ComparedCommit]:
        return [
            ComparedCommit(
                sha=str(commit.get("sha", "")),
                message=str(commit.get("commit", {}).get("message", "")).strip(),
                author_name=commit.get("commit", {}).get("author", {}).get("name"),
                committed_at=commit.get("commit", {}).get("author", {}).get("date"),
                url=commit.get("html_url"),
            )
            for commit in commits_payload
        ]

    def _build_changed_files(self, files_payload: list[dict]) -> list[ChangedFile]:
        return [
            ChangedFile(
                file_path=str(file.get("filename", "")),
                status=str(file.get("status", "modified")),
                additions=int(file.get("additions", 0) or 0),
                deletions=int(file.get("deletions", 0) or 0),
                patch_excerpt=(str(file.get("patch", ""))[:1200] or None),
            )
            for file in files_payload
        ]

    def _build_comparison_context(
        self,
        *,
        repository_name: str,
        base_ref: str,
        head_ref: str,
        title: str,
        commits: list[ComparedCommit],
        files: list[ChangedFile],
    ) -> str:
        return "\n\n".join(
            [
                f"TITLE: {title}",
                f"REPOSITORY: {repository_name}",
                f"BASE REF: {base_ref}",
                f"HEAD REF: {head_ref}",
                f"COMMITS:\n{self._build_commit_lines(commits)}",
                f"FILES:\n{self._build_file_sections(files)}",
            ]
        )

    def _build_review_context(
        self,
        *,
        title: str,
        review_target: str,
        commits: list[ComparedCommit],
        files: list[ChangedFile],
    ) -> str:
        return "\n\n".join(
            [
                f"TITLE: {title}",
                f"TARGET: {review_target}",
                f"COMMITS:\n{self._build_commit_lines(commits)}",
                f"FILES:\n{self._build_file_sections(files)}",
            ]
        )

    def _build_commit_lines(self, commits: list[ComparedCommit]) -> str:
        commit_lines = [
            f"- {commit.sha[:8]} | {commit.author_name or 'unknown'} | {commit.message}"
            for commit in commits[:20]
        ]
        return "\n".join(commit_lines) if commit_lines else "- none"

    def _build_file_sections(self, files: list[ChangedFile]) -> str:
        file_sections = [
            "\n".join(
                [
                    f"FILE: {file.file_path}",
                    f"STATUS: {file.status}",
                    f"ADDITIONS: {file.additions}",
                    f"DELETIONS: {file.deletions}",
                    f"PATCH:\n{file.patch_excerpt or '(patch unavailable)'}",
                ]
            )
            for file in files[:20]
        ]
        return "\n\n".join(file_sections) if file_sections else "- none"
