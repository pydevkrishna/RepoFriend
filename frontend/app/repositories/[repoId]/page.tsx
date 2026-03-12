"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  GitCommitHorizontal,
  GitPullRequest,
  LoaderCircle,
  RefreshCcw,
  Sparkles,
  SplitSquareVertical,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useState } from "react";

import { ProtectedRoute } from "@/components/ProtectedRoute";
import { useRepos } from "@/hooks/useRepos";
import { useRepositoryInsights } from "@/hooks/useRepositoryInsights";
import { formatDateTime } from "@/lib/utils";

export default function RepositoryInsightsPage() {
  const params = useParams<{ repoId: string }>();
  const repositoryId = params.repoId;
  const { repositoriesQuery } = useRepos();
  const repository = repositoriesQuery.data?.find((item) => item.id === repositoryId);
  const {
    summaryQuery,
    generateSummaryMutation,
    analyzeChangesMutation,
    reviewPullRequestMutation,
    reviewCommitMutation,
  } = useRepositoryInsights(repositoryId);

  const [baseRef, setBaseRef] = useState<string | null>(null);
  const [headRef, setHeadRef] = useState("");
  const [pullRequestNumber, setPullRequestNumber] = useState("");
  const [pullRequestReviewNumber, setPullRequestReviewNumber] = useState("");
  const [commitReviewSha, setCommitReviewSha] = useState("");

  async function handleAnalyzeChanges(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await analyzeChangesMutation.mutateAsync({
      baseRef: (baseRef ?? repository?.default_branch ?? "") || undefined,
      headRef: headRef || undefined,
      pullRequestNumber: pullRequestNumber ? Number(pullRequestNumber) : undefined,
    });
  }

  async function handleReviewPullRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await reviewPullRequestMutation.mutateAsync({
      pullRequestNumber: Number(pullRequestReviewNumber),
    });
  }

  async function handleReviewCommit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await reviewCommitMutation.mutateAsync({
      commitSha: commitReviewSha.trim(),
    });
  }

  return (
    <ProtectedRoute>
      {repositoriesQuery.isLoading ? (
        <div className="panel flex min-h-[70vh] items-center justify-center rounded-[1.8rem] px-6 py-8 text-sm text-muted">
          Loading repository insights...
        </div>
      ) : repository ? (
        <div className="space-y-8 pb-10">
          <section className="panel-strong overflow-hidden rounded-[2rem] px-6 py-8 sm:px-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.34em] text-accent/80">Repository insights</p>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  {repository.repo_full_name ?? repository.repo_name}
                </h1>
                <p className="mt-4 max-w-3xl text-base leading-8 text-muted-strong">
                  Generate a grounded architecture summary, inspect entry points, review pull requests and commits,
                  and analyze branch or PR changes from GitHub metadata.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-muted">
                {repository.default_branch ? (
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    Indexed branch: {repository.default_branch}
                  </span>
                ) : null}
                {repository.last_indexed_commit_sha ? (
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    HEAD: {repository.last_indexed_commit_sha.slice(0, 8)}
                  </span>
                ) : null}
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                  Updated: {formatDateTime(repository.updated_at ?? repository.created_at)}
                </span>
                <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-emerald-200">
                  Incremental sync ready
                </span>
                <Link
                  href={`/chat/${repository.id}`}
                  className="rounded-full border border-accent/20 bg-accent/10 px-3 py-1.5 text-accent transition hover:bg-accent/15"
                >
                  Open chat
                </Link>
              </div>
            </div>
          </section>

          <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <article className="panel rounded-[1.8rem] p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.24em] text-accent/75">Repository summary</p>
                  <h2 className="mt-2 text-2xl font-semibold text-white">Architecture overview</h2>
                </div>
                <button
                  type="button"
                  onClick={() => void generateSummaryMutation.mutateAsync(Boolean(summaryQuery.data))}
                  disabled={generateSummaryMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-2 text-sm font-medium text-accent transition hover:bg-accent/15 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
                >
                  {generateSummaryMutation.isPending ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : summaryQuery.data ? (
                    <RefreshCcw className="size-4" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  {summaryQuery.data ? "Refresh summary" : "Generate summary"}
                </button>
              </div>

              {summaryQuery.data ? (
                <div className="mt-6 space-y-6">
                  <p className="text-sm leading-8 text-muted-strong">{summaryQuery.data.architecture_overview}</p>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-accent/75">Tech stack</h3>
                      <div className="flex flex-wrap gap-2">
                        {summaryQuery.data.tech_stack.length ? (
                          summaryQuery.data.tech_stack.map((item) => (
                            <span key={item} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-muted-strong">
                              {item}
                            </span>
                          ))
                        ) : (
                          <p className="text-sm text-muted">No stack items inferred from the indexed context yet.</p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-accent/75">Entry points</h3>
                      <div className="space-y-3">
                        {summaryQuery.data.entry_points.length ? (
                          summaryQuery.data.entry_points.map((entryPoint) => (
                            <div key={`${entryPoint.file_path}-${entryPoint.name}`} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                              <p className="font-medium text-white">{entryPoint.name}</p>
                              <p className="mt-1 text-xs text-accent">{entryPoint.file_path}</p>
                              <p className="mt-2 text-sm leading-7 text-muted-strong">{entryPoint.reason}</p>
                            </div>
                          ))
                        ) : (
                          <p className="text-sm text-muted">No entry points were surfaced from the available context.</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-accent/75">Key modules</h3>
                      <div className="space-y-3">
                        {summaryQuery.data.key_modules.length ? (
                          summaryQuery.data.key_modules.map((module) => (
                            <div key={`${module.file_path}-${module.name}`} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                              <p className="font-medium text-white">{module.name}</p>
                              <p className="mt-1 text-xs text-accent">{module.file_path}</p>
                              <p className="mt-2 text-sm leading-7 text-muted-strong">{module.purpose}</p>
                            </div>
                          ))
                        ) : (
                          <p className="text-sm text-muted">No key modules were returned by the summary generator.</p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-accent/75">Important files</h3>
                      <div className="space-y-3">
                        {summaryQuery.data.important_files.length ? (
                          summaryQuery.data.important_files.map((item) => (
                            <div key={item.file_path} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                              <p className="font-medium text-white">{item.file_path}</p>
                              <p className="mt-2 text-sm leading-7 text-muted-strong">{item.reason}</p>
                            </div>
                          ))
                        ) : (
                          <p className="text-sm text-muted">No important files were highlighted yet.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : summaryQuery.isError ? (
                <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-white/5 px-5 py-6 text-sm text-muted">
                  Generate a summary to capture the repository architecture, important files, and entry points.
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-white/5 px-5 py-6 text-sm text-muted">
                  No summary yet. Generate one from the indexed repository context.
                </div>
              )}
            </article>

            <article className="panel rounded-[1.8rem] p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                  <SplitSquareVertical className="size-5" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.24em] text-accent/75">PR and commit analysis</p>
                  <h2 className="mt-2 text-2xl font-semibold text-white">Compare branches, commits, or PRs</h2>
                </div>
              </div>

              <form onSubmit={(event) => void handleAnalyzeChanges(event)} className="mt-6 space-y-3">
                <input
                  value={pullRequestNumber}
                  onChange={(event) => setPullRequestNumber(event.target.value)}
                  inputMode="numeric"
                  placeholder="Pull request number (optional)"
                  className="w-full rounded-[1.15rem] border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none placeholder:text-muted focus:border-accent/25"
                />
                <input
                  value={baseRef ?? repository?.default_branch ?? ""}
                  onChange={(event) => setBaseRef(event.target.value)}
                  placeholder="Base branch or commit SHA"
                  className="w-full rounded-[1.15rem] border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none placeholder:text-muted focus:border-accent/25"
                />
                <input
                  value={headRef}
                  onChange={(event) => setHeadRef(event.target.value)}
                  placeholder="Head branch or commit SHA"
                  className="w-full rounded-[1.15rem] border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none placeholder:text-muted focus:border-accent/25"
                />
                <button
                  type="submit"
                  disabled={analyzeChangesMutation.isPending}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[1.15rem] bg-accent px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
                >
                  {analyzeChangesMutation.isPending ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <SplitSquareVertical className="size-4" />
                  )}
                  Analyze changes
                </button>
              </form>

              {analyzeChangesMutation.data ? (
                <div className="mt-6 space-y-5">
                  <div>
                    <p className="text-sm uppercase tracking-[0.22em] text-accent/75">Summary</p>
                    <div className="markdown mt-3 text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{analyzeChangesMutation.data.summary}</ReactMarkdown>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs text-muted">
                    <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                      Base: {analyzeChangesMutation.data.base_ref}
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                      Head: {analyzeChangesMutation.data.head_ref}
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                      Commits: {analyzeChangesMutation.data.commit_count}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-accent/75">Commits</h3>
                    <div className="space-y-3">
                      {analyzeChangesMutation.data.commits.map((commit) => (
                        <div key={commit.sha} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <p className="font-medium text-white">{commit.message}</p>
                          <p className="mt-1 text-xs text-muted">
                            {commit.sha.slice(0, 8)} {commit.author_name ? `- ${commit.author_name}` : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-accent/75">Changed files</h3>
                    <div className="space-y-3">
                      {analyzeChangesMutation.data.files.map((file) => (
                        <div key={file.file_path} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="font-medium text-white">{file.file_path}</p>
                            <span className="rounded-full border border-white/10 bg-slate-950/50 px-3 py-1 text-xs text-muted-strong">
                              {file.status} - +{file.additions} / -{file.deletions}
                            </span>
                          </div>
                          {file.patch_excerpt ? (
                            <pre className="mt-3 overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/70 p-3 text-xs text-muted-strong">
                              {file.patch_excerpt}
                            </pre>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : analyzeChangesMutation.error ? (
                <div className="mt-6 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                  {analyzeChangesMutation.error.message}
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-white/5 px-5 py-6 text-sm text-muted">
                  Compare two refs or enter a PR number to generate a grounded change analysis.
                </div>
              )}
            </article>
          </section>

          <section className="grid gap-6 xl:grid-cols-2">
            <article className="panel rounded-[1.8rem] p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                  <GitPullRequest className="size-5" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.24em] text-accent/75">PR reviewer</p>
                  <h2 className="mt-2 text-2xl font-semibold text-white">Review a pull request</h2>
                </div>
              </div>

              <form onSubmit={(event) => void handleReviewPullRequest(event)} className="mt-6 space-y-3">
                <input
                  value={pullRequestReviewNumber}
                  onChange={(event) => setPullRequestReviewNumber(event.target.value)}
                  inputMode="numeric"
                  placeholder="Pull request number"
                  className="w-full rounded-[1.15rem] border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none placeholder:text-muted focus:border-accent/25"
                />
                <button
                  type="submit"
                  disabled={reviewPullRequestMutation.isPending || !pullRequestReviewNumber.trim()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[1.15rem] bg-accent px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
                >
                  {reviewPullRequestMutation.isPending ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <GitPullRequest className="size-4" />
                  )}
                  Review pull request
                </button>
              </form>

              {reviewPullRequestMutation.data ? (
                <div className="mt-6 space-y-5">
                  <div>
                    <p className="text-sm uppercase tracking-[0.22em] text-accent/75">Review</p>
                    <div className="markdown mt-3 text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{reviewPullRequestMutation.data.review}</ReactMarkdown>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-accent/75">Changed files</h3>
                    <div className="space-y-3">
                      {reviewPullRequestMutation.data.files.map((file) => (
                        <div key={file.file_path} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="font-medium text-white">{file.file_path}</p>
                            <span className="rounded-full border border-white/10 bg-slate-950/50 px-3 py-1 text-xs text-muted-strong">
                              {file.status} - +{file.additions} / -{file.deletions}
                            </span>
                          </div>
                          {file.patch_excerpt ? (
                            <pre className="mt-3 overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/70 p-3 text-xs text-muted-strong">
                              {file.patch_excerpt}
                            </pre>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : reviewPullRequestMutation.error ? (
                <div className="mt-6 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                  {reviewPullRequestMutation.error.message}
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-white/5 px-5 py-6 text-sm text-muted">
                  Generate a developer-focused review from the PR diff and changed files.
                </div>
              )}
            </article>

            <article className="panel rounded-[1.8rem] p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                  <GitCommitHorizontal className="size-5" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.24em] text-accent/75">Commit reviewer</p>
                  <h2 className="mt-2 text-2xl font-semibold text-white">Review a single commit</h2>
                </div>
              </div>

              <form onSubmit={(event) => void handleReviewCommit(event)} className="mt-6 space-y-3">
                <input
                  value={commitReviewSha}
                  onChange={(event) => setCommitReviewSha(event.target.value)}
                  placeholder="Commit SHA"
                  className="w-full rounded-[1.15rem] border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none placeholder:text-muted focus:border-accent/25"
                />
                <button
                  type="submit"
                  disabled={reviewCommitMutation.isPending || !commitReviewSha.trim()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[1.15rem] bg-accent px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
                >
                  {reviewCommitMutation.isPending ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <GitCommitHorizontal className="size-4" />
                  )}
                  Review commit
                </button>
              </form>

              {reviewCommitMutation.data ? (
                <div className="mt-6 space-y-5">
                  <div>
                    <p className="text-sm uppercase tracking-[0.22em] text-accent/75">Review</p>
                    <div className="markdown mt-3 text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{reviewCommitMutation.data.review}</ReactMarkdown>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-accent/75">Changed files</h3>
                    <div className="space-y-3">
                      {reviewCommitMutation.data.files.map((file) => (
                        <div key={file.file_path} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="font-medium text-white">{file.file_path}</p>
                            <span className="rounded-full border border-white/10 bg-slate-950/50 px-3 py-1 text-xs text-muted-strong">
                              {file.status} - +{file.additions} / -{file.deletions}
                            </span>
                          </div>
                          {file.patch_excerpt ? (
                            <pre className="mt-3 overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/70 p-3 text-xs text-muted-strong">
                              {file.patch_excerpt}
                            </pre>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : reviewCommitMutation.error ? (
                <div className="mt-6 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                  {reviewCommitMutation.error.message}
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-white/5 px-5 py-6 text-sm text-muted">
                  Review a single commit diff to surface regressions, risks, and missing test coverage.
                </div>
              )}
            </article>
          </section>
        </div>
      ) : (
        <div className="panel flex min-h-[70vh] items-center justify-center rounded-[1.8rem] px-6 py-8 text-sm text-muted">
          Repository not found. Return to the dashboard and choose another indexed repository.
        </div>
      )}
    </ProtectedRoute>
  );
}
