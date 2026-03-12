"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { LoaderCircle, Search, WandSparkles } from "lucide-react";

import { ProtectedRoute } from "@/components/ProtectedRoute";
import { RepoCard } from "@/components/RepoCard";
import { useAuth } from "@/hooks/useAuth";
import { useRepos } from "@/hooks/useRepos";
import { cn } from "@/lib/utils";

const DAILY_INDEX_LIMIT = 2;

function buildRepositoryActionKey(repositoryUrl: string, branch?: string | null) {
  return `${repositoryUrl.trim().toLowerCase()}::${(branch ?? "").trim().toLowerCase()}`;
}

function normalizeRepositoryUrl(repositoryUrl: string) {
  return repositoryUrl.trim().toLowerCase();
}

function getUtcDayKey(timestamp?: string | null) {
  if (!timestamp) {
    return null;
  }

  return new Date(timestamp).toISOString().slice(0, 10);
}

function isRepositoryIndexing(status: string) {
  return status === "queued" || status === "indexing";
}

export default function DashboardPage() {
  const { githubAccessToken, profile } = useAuth();
  const { repositoriesQuery, githubRepositoriesQuery, indexRepositoryMutation, getIndexedRepositoryByUrl } = useRepos();

  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [branch, setBranch] = useState("");
  const [search, setSearch] = useState("");
  const [activeRepositoryActionKey, setActiveRepositoryActionKey] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const manualFormActionKey = buildRepositoryActionKey(repositoryUrl, branch || undefined);
  const isManualFormBusy = indexRepositoryMutation.isPending && activeRepositoryActionKey === manualFormActionKey;
  const hasActiveRepositoryIndexing = (repositoriesQuery.data ?? []).some((repository) =>
    isRepositoryIndexing(repository.indexing_status),
  );
  const globalIndexingLock = indexRepositoryMutation.isPending || hasActiveRepositoryIndexing;
  const todayUtcKey = new Date().toISOString().slice(0, 10);

  const todaysIndexedRepositoryUrls = useMemo(() => {
    const repositoryUrls = new Set<string>();

    for (const repository of repositoriesQuery.data ?? []) {
      const repositoryDayKey = getUtcDayKey(repository.updated_at ?? repository.created_at);
      if (repositoryDayKey === todayUtcKey) {
        repositoryUrls.add(normalizeRepositoryUrl(repository.repository_url));
      }
    }

    return repositoryUrls;
  }, [repositoriesQuery.data, todayUtcKey]);

  const hasReachedDailyIndexLimit = todaysIndexedRepositoryUrls.size >= DAILY_INDEX_LIMIT;
  const normalizedManualRepositoryUrl = normalizeRepositoryUrl(repositoryUrl);
  const manualFormBlockedByDailyLimit =
    Boolean(repositoryUrl.trim()) &&
    hasReachedDailyIndexLimit &&
    !todaysIndexedRepositoryUrls.has(normalizedManualRepositoryUrl);
  const isManualFormDisabled = !repositoryUrl.trim() || (globalIndexingLock && !isManualFormBusy) || manualFormBlockedByDailyLimit;

  const filteredIndexedRepositories = useMemo(() => {
    const repositories = repositoriesQuery.data ?? [];
    if (!deferredSearch) {
      return repositories;
    }

    return repositories.filter((repository) =>
      `${repository.repo_name} ${repository.repo_full_name ?? ""} ${repository.repository_url}`
        .toLowerCase()
        .includes(deferredSearch),
    );
  }, [deferredSearch, repositoriesQuery.data]);

  const filteredGitHubRepositories = useMemo(() => {
    const repositories = githubRepositoriesQuery.data ?? [];
    if (!deferredSearch) {
      return repositories;
    }

    return repositories.filter((repository) =>
      `${repository.name} ${repository.full_name} ${repository.html_url}`.toLowerCase().includes(deferredSearch),
    );
  }, [deferredSearch, githubRepositoriesQuery.data]);

  async function handleIndexRepository(input: { repositoryUrl: string; branch?: string }) {
    const actionKey = buildRepositoryActionKey(input.repositoryUrl, input.branch);
    setActiveRepositoryActionKey(actionKey);

    try {
      await indexRepositoryMutation.mutateAsync({
        repositoryUrl: input.repositoryUrl,
        branch: input.branch,
        forceReindex: false,
      });

      setRepositoryUrl("");
      setBranch("");
    } finally {
      setActiveRepositoryActionKey(null);
    }
  }

  return (
    <ProtectedRoute>
      <div className="space-y-8 pb-10">
        <section className="panel-strong overflow-hidden rounded-[2rem] px-6 py-8 sm:px-8">
          <div className="grid gap-8 lg:grid-cols-[1fr_0.9fr] lg:items-start">
            <div>
              <p className="text-sm uppercase tracking-[0.34em] text-accent/80">Developer workspace</p>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Welcome back{profile?.name ? `, ${profile.name.split(" ")[0]}` : ""}.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-8 text-muted-strong">
                Index repositories, monitor ingestion status, and open grounded chats once vector search is ready.
              </p>
            </div>

            <div className="rounded-[1.75rem] border border-white/10 bg-slate-950/60 p-5">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                  <WandSparkles className="size-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">Index a repository</h2>
                  <p className="text-sm text-muted">Paste any GitHub URL or owner/repo slug.</p>
                </div>
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleIndexRepository({ repositoryUrl, branch: branch || undefined });
                }}
                className="mt-5 space-y-3"
              >
                <input
                  value={repositoryUrl}
                  onChange={(event) => setRepositoryUrl(event.target.value)}
                  placeholder="https://github.com/vercel/next.js"
                  className="w-full rounded-[1.15rem] border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none ring-0 placeholder:text-muted focus:border-accent/25"
                />
                <input
                  value={branch}
                  onChange={(event) => setBranch(event.target.value)}
                  placeholder="Branch (optional)"
                  className="w-full rounded-[1.15rem] border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none ring-0 placeholder:text-muted focus:border-accent/25"
                />
                <button
                  type="submit"
                  disabled={isManualFormDisabled}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[1.15rem] bg-accent px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
                >
                  {isManualFormBusy ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <WandSparkles className="size-4" />
                  )}
                  Start indexing
                </button>
              </form>

              {globalIndexingLock && !isManualFormBusy ? (
                <p className="mt-3 text-sm text-muted">Only one repository can be indexed at a time.</p>
              ) : null}

              <p className="mt-3 text-sm text-muted">
                Daily free-tier limit: 2 repositories per account in the current UTC day.
              </p>

              {manualFormBlockedByDailyLimit ? (
                <p className="mt-3 text-sm text-amber-200">
                  You have already used today&apos;s 2-repository indexing limit. Come back tomorrow to add another one.
                </p>
              ) : null}

              {indexRepositoryMutation.error ? (
                <div className="mt-4 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                  {indexRepositoryMutation.error.message}
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-accent/75">Repository inventory</p>
            <h2 className="mt-2 text-2xl font-semibold text-white">Browse and manage repositories</h2>
          </div>
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search indexed or GitHub repositories"
              className="w-full rounded-full border border-white/10 bg-white/5 py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-muted focus:border-accent/25"
            />
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">Indexed repositories</h3>
            <span className="text-sm text-muted">{repositoriesQuery.data?.length ?? 0} items</span>
          </div>

          {repositoriesQuery.isLoading ? (
            <div className="panel rounded-[1.6rem] px-5 py-8 text-sm text-muted">
              Loading indexed repositories from the backend...
            </div>
          ) : repositoriesQuery.error ? (
            <div className="panel rounded-[1.6rem] border-rose-400/20 bg-rose-400/10 px-5 py-8 text-sm text-rose-100">
              {repositoriesQuery.error.message}
            </div>
          ) : filteredIndexedRepositories.length ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {filteredIndexedRepositories.map((repository) => {
                const repositoryActionKey = buildRepositoryActionKey(repository.repository_url, repository.default_branch);
                const normalizedRepositoryUrl = normalizeRepositoryUrl(repository.repository_url);
                const isRepositoryBusy =
                  indexRepositoryMutation.isPending && activeRepositoryActionKey === repositoryActionKey;
                const isBlockedByDailyLimit =
                  hasReachedDailyIndexLimit && !todaysIndexedRepositoryUrls.has(normalizedRepositoryUrl);
                const linkedGitHubRepository = (githubRepositoriesQuery.data ?? []).find(
                  (githubRepository) =>
                    normalizeRepositoryUrl(githubRepository.html_url) === normalizedRepositoryUrl,
                );

                return (
                  <RepoCard
                    key={repository.id}
                    title={repository.repo_name}
                    subtitle={repository.repo_full_name}
                    description={
                      repository.last_error
                        ? `Last indexing error: ${repository.last_error}`
                        : "Indexed through RepoFriend and ready for semantic retrieval."
                    }
                    repositoryUrl={repository.repository_url}
                    defaultBranch={repository.default_branch}
                    lastUpdated={repository.updated_at ?? repository.created_at}
                    status={repository.indexing_status}
                    indexingProgress={repository.indexing_progress}
                    isPrivate={linkedGitHubRepository?.private}
                    isBusy={isRepositoryBusy}
                    disableIndexAction={
                      (globalIndexingLock && !isRepositoryBusy && !isRepositoryIndexing(repository.indexing_status)) ||
                      isBlockedByDailyLimit
                    }
                    onIndex={() =>
                      void handleIndexRepository({
                        repositoryUrl: repository.repository_url,
                        branch: repository.default_branch ?? undefined,
                      })
                    }
                    chatHref={repository.indexing_status === "completed" ? `/chat/${repository.id}` : undefined}
                    summaryHref={repository.indexing_status === "completed" ? `/repositories/${repository.id}` : undefined}
                  />
                );
              })}
            </div>
          ) : (
            <div className="panel rounded-[1.6rem] border-dashed px-5 py-8 text-sm text-muted">
              No indexed repositories yet. Start by indexing a GitHub repository above.
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-white">GitHub repositories</h3>
              <p className="text-sm text-muted">
                {githubAccessToken
                  ? "Fetched directly from your GitHub account."
                  : "Sign in with GitHub to browse repositories automatically."}
              </p>
            </div>
            <span
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs uppercase tracking-[0.18em]",
                githubAccessToken
                  ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
                  : "border-white/10 bg-white/5 text-muted",
              )}
            >
              {githubAccessToken ? "GitHub linked" : "Manual mode"}
            </span>
          </div>

          {githubAccessToken ? (
            githubRepositoriesQuery.isLoading ? (
              <div className="panel rounded-[1.6rem] px-5 py-8 text-sm text-muted">
                Loading repositories from GitHub...
              </div>
            ) : githubRepositoriesQuery.error ? (
              <div className="panel rounded-[1.6rem] border-rose-400/20 bg-rose-400/10 px-5 py-8 text-sm text-rose-100">
                {githubRepositoriesQuery.error.message}
              </div>
            ) : filteredGitHubRepositories.length ? (
              <div className="grid gap-4 xl:grid-cols-2">
                {filteredGitHubRepositories.map((repository) => {
                  const indexedRepository = getIndexedRepositoryByUrl(repository.html_url);
                  const repositoryActionKey = buildRepositoryActionKey(repository.html_url, repository.default_branch);
                  const normalizedRepositoryUrl = normalizeRepositoryUrl(repository.html_url);
                  const isRepositoryBusy =
                    indexRepositoryMutation.isPending && activeRepositoryActionKey === repositoryActionKey;
                  const isBlockedByDailyLimit =
                    hasReachedDailyIndexLimit && !todaysIndexedRepositoryUrls.has(normalizedRepositoryUrl);

                  return (
                    <RepoCard
                      key={repository.id}
                      title={repository.name}
                      subtitle={repository.full_name}
                      description={repository.description}
                      repositoryUrl={repository.html_url}
                      defaultBranch={repository.default_branch}
                      language={repository.language}
                      lastUpdated={repository.updated_at}
                      isPrivate={repository.private}
                      status={indexedRepository?.indexing_status ?? "not_indexed"}
                      indexingProgress={indexedRepository?.indexing_progress ?? 0}
                      isBusy={isRepositoryBusy}
                      disableIndexAction={
                        (globalIndexingLock &&
                          !isRepositoryBusy &&
                          !isRepositoryIndexing(indexedRepository?.indexing_status ?? "not_indexed")) ||
                        isBlockedByDailyLimit
                      }
                      onIndex={() =>
                        void handleIndexRepository({
                          repositoryUrl: repository.html_url,
                          branch: repository.default_branch,
                        })
                      }
                      chatHref={
                        indexedRepository?.indexing_status === "completed"
                          ? `/chat/${indexedRepository.id}`
                          : undefined
                      }
                      summaryHref={
                        indexedRepository?.indexing_status === "completed"
                          ? `/repositories/${indexedRepository.id}`
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <div className="panel rounded-[1.6rem] border-dashed px-5 py-8 text-sm text-muted">
                No GitHub repositories matched your search.
              </div>
            )
          ) : (
            <div className="panel rounded-[1.6rem] border-dashed px-5 py-8 text-sm text-muted">
              Google-authenticated users can still index repositories manually by URL. Use GitHub sign-in for automatic
              repository discovery.
            </div>
          )}
        </section>
      </div>
    </ProtectedRoute>
  );
}

