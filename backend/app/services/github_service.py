import asyncio
import hashlib
import hmac
import json
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlparse
from urllib.request import Request, urlopen

from app.config import get_settings


class GitHubService:
    def __init__(self, access_token: str | None = None) -> None:
        self.settings = get_settings()
        self.access_token = access_token or self.settings.github_token

    def normalize_repository_url(self, repository_url: str) -> str:
        value = repository_url.strip()
        if not value:
            raise ValueError("Repository URL cannot be empty.")

        if "://" not in value:
            value = f"https://github.com/{value.lstrip('/')}"

        parsed = urlparse(value)
        if parsed.netloc.lower() not in {"github.com", "www.github.com"}:
            raise ValueError("Only GitHub repositories are supported.")

        path = parsed.path.rstrip("/")
        if path.endswith(".git"):
            path = path[:-4]

        segments = [segment for segment in path.split("/") if segment]
        if len(segments) < 2:
            raise ValueError("Repository URL must include both owner and repository name.")

        owner, repository = segments[0], segments[1]
        return f"https://github.com/{owner}/{repository}"

    def extract_repository_names(self, repository_url: str) -> tuple[str, str]:
        normalized_url = self.normalize_repository_url(repository_url)
        path = urlparse(normalized_url).path.strip("/")
        owner, repository = path.split("/", maxsplit=1)
        return repository, f"{owner}/{repository}"

    def extract_owner_and_repository(self, repository_url: str) -> tuple[str, str]:
        normalized_url = self.normalize_repository_url(repository_url)
        path = urlparse(normalized_url).path.strip("/")
        return tuple(path.split("/", maxsplit=1))  # type: ignore[return-value]

    def build_clone_url(self, repository_url: str) -> str:
        normalized_url = self.normalize_repository_url(repository_url)
        clone_url = f"{normalized_url}.git"

        if not self.access_token:
            return clone_url

        parsed = urlparse(clone_url)
        return parsed._replace(netloc=f"x-access-token:{self.access_token}@{parsed.netloc}").geturl()

    async def clone_repository(self, repository_url: str, target_dir: str, branch: str | None = None) -> Path:
        clone_url = self.build_clone_url(repository_url)
        command = ["git", "clone", "--depth", "1"]

        if branch:
            command.extend(["--branch", branch])

        command.extend([clone_url, target_dir])
        process = await asyncio.create_subprocess_exec(
            *command,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        _, stderr = await process.communicate()

        if process.returncode != 0:
            error_message = stderr.decode("utf-8", errors="ignore").strip()
            if "403" in error_message and "access" in error_message.lower():
                if self.access_token:
                    raise RuntimeError(
                        "Your GitHub account does not have access to this private repository."
                    )
                raise RuntimeError(
                    "This repository appears to be private. Sign in with GitHub to index private repositories."
                )
            raise RuntimeError(f"Failed to clone repository: {error_message}")

        return Path(target_dir)

    async def fetch_pull_request(self, repository_url: str, pull_request_number: int) -> dict:
        owner, repository = self.extract_owner_and_repository(repository_url)
        return await asyncio.to_thread(
            self._github_api_get_json,
            f"https://api.github.com/repos/{owner}/{repository}/pulls/{pull_request_number}",
        )

    async def fetch_commit(self, repository_url: str, commit_sha: str) -> dict:
        owner, repository = self.extract_owner_and_repository(repository_url)
        return await asyncio.to_thread(
            self._github_api_get_json,
            f"https://api.github.com/repos/{owner}/{repository}/commits/{quote(commit_sha, safe='')}",
        )

    async def compare_refs(self, repository_url: str, base_ref: str, head_ref: str) -> dict:
        owner, repository = self.extract_owner_and_repository(repository_url)
        comparison_spec = f"{quote(base_ref, safe='')}...{quote(head_ref, safe='')}"
        return await asyncio.to_thread(
            self._github_api_get_json,
            f"https://api.github.com/repos/{owner}/{repository}/compare/{comparison_spec}",
        )

    async def get_head_commit_sha(self, repository_dir: Path) -> str:
        process = await asyncio.create_subprocess_exec(
            "git",
            "-C",
            str(repository_dir),
            "rev-parse",
            "HEAD",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await process.communicate()
        if process.returncode != 0:
            error_message = stderr.decode("utf-8", errors="ignore").strip()
            raise RuntimeError(f"Failed to determine repository HEAD commit: {error_message}")

        head_commit_sha = stdout.decode("utf-8", errors="ignore").strip()
        if not head_commit_sha:
            raise RuntimeError("Failed to determine repository HEAD commit.")

        return head_commit_sha

    def verify_webhook_signature(self, payload: bytes, signature_header: str | None) -> bool:
        webhook_secret = self.settings.github_webhook_secret
        if not webhook_secret or not signature_header:
            return False

        expected_signature = "sha256=" + hmac.new(
            webhook_secret.encode("utf-8"),
            payload,
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(expected_signature, signature_header)

    def _github_api_get_json(self, url: str) -> dict:
        headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        if self.access_token:
            headers["Authorization"] = f"Bearer {self.access_token}"

        request = Request(url, headers=headers)
        try:
            with urlopen(request, timeout=30) as response:
                return json.loads(response.read().decode("utf-8"))
        except HTTPError as exc:
            payload = exc.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"GitHub API request failed ({exc.code}): {payload or exc.reason}") from exc
        except URLError as exc:
            raise RuntimeError(f"GitHub API request failed: {exc.reason}") from exc
