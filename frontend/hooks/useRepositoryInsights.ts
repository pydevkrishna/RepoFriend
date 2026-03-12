"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  analyzeRepositoryChanges,
  fetchRepositorySummary,
  generateRepositorySummary,
  reviewCommit,
  reviewPullRequest,
} from "@/lib/api";
import type { ChangeAnalysisInput, CommitReviewInput, PullRequestReviewInput } from "@/types";

export function useRepositoryInsights(repositoryId: string) {
  const queryClient = useQueryClient();

  const summaryQuery = useQuery({
    queryKey: ["repository-summary", repositoryId],
    queryFn: () => fetchRepositorySummary(repositoryId),
    enabled: Boolean(repositoryId),
    retry: false,
  });

  const generateSummaryMutation = useMutation({
    mutationFn: (refresh: boolean) => generateRepositorySummary(repositoryId, refresh),
    onSuccess: async (summary) => {
      queryClient.setQueryData(["repository-summary", repositoryId], summary);
      await queryClient.invalidateQueries({ queryKey: ["repository-summary", repositoryId] });
    },
  });

  const analyzeChangesMutation = useMutation({
    mutationFn: (input: ChangeAnalysisInput) => analyzeRepositoryChanges(repositoryId, input),
  });

  const reviewPullRequestMutation = useMutation({
    mutationFn: (input: PullRequestReviewInput) => reviewPullRequest(repositoryId, input),
  });

  const reviewCommitMutation = useMutation({
    mutationFn: (input: CommitReviewInput) => reviewCommit(repositoryId, input),
  });

  return {
    summaryQuery,
    generateSummaryMutation,
    analyzeChangesMutation,
    reviewPullRequestMutation,
    reviewCommitMutation,
  };
}
