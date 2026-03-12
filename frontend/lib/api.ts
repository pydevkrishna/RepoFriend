import { auth } from "@/lib/firebase";
import { getStoredGitHubAccessToken } from "@/lib/auth";
import type {
  ChangeAnalysisInput,
  ChangeAnalysisResult,
  ChatResponse,
  ConversationClearResponse,
  CodeReviewResult,
  CommitReviewInput,
  Conversation,
  ConversationDetail,
  GitHubRepository,
  IndexRepositoryInput,
  IndexRepositoryResponse,
  PullRequestReviewInput,
  RepositorySummary,
  Repository,
} from "@/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const RATE_LIMIT_ERROR_MESSAGE = "Rate limit reached. Please come back tomorrow and try again.";

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function buildApiUrl(pathname: string) {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  return `${API_BASE_URL}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

async function getAuthorizationHeader() {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return null;
  }

  const token = await currentUser.getIdToken();
  return `Bearer ${token}`;
}

async function request<T>(pathname: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

  const authorizationHeader = await getAuthorizationHeader();
  if (authorizationHeader) {
    headers.set("Authorization", authorizationHeader);
  }

  const githubAccessToken = getStoredGitHubAccessToken();
  if (githubAccessToken) {
    headers.set("X-GitHub-Access-Token", githubAccessToken);
  }

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(buildApiUrl(pathname), {
    ...init,
    headers,
  });

  if (!response.ok) {
    let detail = "Request failed.";

    try {
      const payload = (await response.json()) as { detail?: string };
      if (typeof payload.detail === "string" && payload.detail.trim()) {
        detail = payload.detail;
      }
    } catch {
      detail = response.statusText || detail;
    }

    throw new ApiError(response.status, normalizeApiErrorDetail(response.status, detail));
  }

  return (await response.json()) as T;
}

function normalizeApiErrorDetail(status: number, detail: string) {
  const normalizedDetail = detail.toLowerCase();

  if (
    status === 429 ||
    (detail.includes("429") &&
      ["resource_exhausted", "quota", "rate limit"].some((marker) => normalizedDetail.includes(marker)))
  ) {
    return RATE_LIMIT_ERROR_MESSAGE;
  }

  return detail;
}

export function fetchRepositories() {
  return request<Repository[]>("/repositories");
}

export function indexRepository(input: IndexRepositoryInput) {
  return request<IndexRepositoryResponse>("/repositories/index-repo", {
    method: "POST",
    body: JSON.stringify({
      repository_url: input.repositoryUrl,
      branch: input.branch ?? null,
      force_reindex: input.forceReindex ?? false,
    }),
  });
}

export function chatWithRepository(input: {
  question: string;
  repositoryIds?: string[];
  repositoryId?: string;
  conversationId?: string;
  topK?: number;
}) {
  return request<ChatResponse>("/chat", {
    method: "POST",
    body: JSON.stringify({
      repository_id: input.repositoryId ?? null,
      repository_ids: input.repositoryIds ?? [],
      conversation_id: input.conversationId ?? null,
      question: input.question,
      top_k: input.topK ?? 15,
    }),
  });
}

export function fetchConversations() {
  return request<Conversation[]>("/conversations");
}

export function fetchConversation(conversationId: string) {
  return request<ConversationDetail>(`/conversations/${conversationId}`);
}

export function clearConversationHistory() {
  return request<ConversationClearResponse>("/conversations", {
    method: "DELETE",
  });
}

export function fetchRepositorySummary(repositoryId: string) {
  return request<RepositorySummary>(`/repositories/${repositoryId}/summary`);
}

export function generateRepositorySummary(repositoryId: string, refresh = false) {
  const suffix = refresh ? "?refresh=true" : "";
  return request<RepositorySummary>(`/repositories/${repositoryId}/summary${suffix}`, {
    method: "POST",
  });
}

export function analyzeRepositoryChanges(repositoryId: string, input: ChangeAnalysisInput) {
  return request<ChangeAnalysisResult>(`/repositories/${repositoryId}/analyze-changes`, {
    method: "POST",
    body: JSON.stringify({
      base_ref: input.baseRef ?? null,
      head_ref: input.headRef ?? null,
      pull_request_number: input.pullRequestNumber ?? null,
    }),
  });
}

export function reviewPullRequest(repositoryId: string, input: PullRequestReviewInput) {
  return request<CodeReviewResult>(`/repositories/${repositoryId}/review-pr`, {
    method: "POST",
    body: JSON.stringify({
      pull_request_number: input.pullRequestNumber,
    }),
  });
}

export function reviewCommit(repositoryId: string, input: CommitReviewInput) {
  return request<CodeReviewResult>(`/repositories/${repositoryId}/review-commit`, {
    method: "POST",
    body: JSON.stringify({
      commit_sha: input.commitSha,
    }),
  });
}

export async function fetchGitHubRepositories(accessToken: string) {
  const response = await fetch("https://api.github.com/user/repos?sort=updated&per_page=100", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (!response.ok) {
    throw new ApiError(response.status, "Unable to fetch GitHub repositories.");
  }

  return (await response.json()) as GitHubRepository[];
}
