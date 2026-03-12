"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchGitHubRepositories, fetchRepositories, indexRepository } from "@/lib/api";
import { normalizeRepositoryUrl } from "@/lib/utils";
import type { IndexRepositoryInput, Repository } from "@/types";

import { useAuth } from "./useAuth";

export function useRepos() {
  const queryClient = useQueryClient();
  const { user, githubAccessToken } = useAuth();

  const repositoriesQuery = useQuery({
    queryKey: ["repositories", user?.uid],
    queryFn: fetchRepositories,
    enabled: Boolean(user),
    // Keep polling while ingestion is active so the dashboard reflects background progress.
    refetchInterval: (query) => {
      const repositories = query.state.data as Repository[] | undefined;
      const hasActiveIndexing = repositories?.some((repository) =>
        ["queued", "indexing"].includes(repository.indexing_status),
      );
      return hasActiveIndexing ? 5_000 : false;
    },
  });

  const githubRepositoriesQuery = useQuery({
    queryKey: ["github-repositories", user?.uid, githubAccessToken],
    queryFn: () => fetchGitHubRepositories(githubAccessToken!),
    enabled: Boolean(user && githubAccessToken),
    staleTime: 120_000,
  });

  const indexRepositoryMutation = useMutation({
    mutationFn: (input: IndexRepositoryInput) => indexRepository(input),
    onSuccess: async (payload) => {
      queryClient.setQueryData<Repository[]>(
        ["repositories", user?.uid],
        (currentRepositories = []) => [
          payload.repository,
          ...currentRepositories.filter((repository) => repository.id !== payload.repository.id),
        ],
      );

      await queryClient.invalidateQueries({ queryKey: ["repositories", user?.uid] });
    },
  });

  function getIndexedRepositoryByUrl(repositoryUrl: string) {
    const normalizedUrl = normalizeRepositoryUrl(repositoryUrl);
    return repositoriesQuery.data?.find(
      (repository) => normalizeRepositoryUrl(repository.repository_url) === normalizedUrl,
    );
  }

  return {
    repositoriesQuery,
    githubRepositoriesQuery,
    indexRepositoryMutation,
    getIndexedRepositoryByUrl,
  };
}

