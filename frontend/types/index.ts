import type { User } from "firebase/auth";

export type IndexingStatus = "queued" | "indexing" | "completed" | "failed";
export type ChatRole = "user" | "assistant";
export type AuthProviderId = "google.com" | "github.com" | null;

export interface Repository {
  id: string;
  user_id: string;
  repo_name: string;
  repo_full_name: string | null;
  repository_url: string;
  default_branch: string | null;
  last_indexed_commit_sha: string | null;
  indexing_status: IndexingStatus;
  indexing_progress: number;
  indexed_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface IndexRepositoryInput {
  repositoryUrl: string;
  branch?: string;
  forceReindex?: boolean;
}

export interface IndexRepositoryResponse {
  message: string;
  repository: Repository;
}

export interface SourceReference {
  repository_id: string | null;
  repository_name: string | null;
  file_path: string;
  function_name: string | null;
  language: string;
  score: number;
  start_line: number | null;
  end_line: number | null;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  sources?: SourceReference[];
  pending?: boolean;
  error?: boolean;
  createdAt: string;
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  default_branch: string;
  updated_at: string;
  language: string | null;
  private: boolean;
}

export interface SummaryModule {
  name: string;
  file_path: string;
  purpose: string;
}

export interface SummaryEntryPoint {
  name: string;
  file_path: string;
  reason: string;
}

export interface SummaryFile {
  file_path: string;
  reason: string;
}

export interface RepositorySummary {
  id: string;
  repository_id: string;
  architecture_overview: string;
  tech_stack: string[];
  key_modules: SummaryModule[];
  entry_points: SummaryEntryPoint[];
  important_files: SummaryFile[];
  generated_at: string;
  updated_at: string | null;
}

export interface ComparedCommit {
  sha: string;
  message: string;
  author_name: string | null;
  committed_at: string | null;
  url: string | null;
}

export interface ChangedFile {
  file_path: string;
  status: string;
  additions: number;
  deletions: number;
  patch_excerpt: string | null;
}

export interface ChangeAnalysisInput {
  baseRef?: string;
  headRef?: string;
  pullRequestNumber?: number;
}

export interface ChangeAnalysisResult {
  repository_id: string;
  title: string;
  summary: string;
  base_ref: string;
  head_ref: string;
  pull_request_number: number | null;
  commit_count: number;
  commits: ComparedCommit[];
  files: ChangedFile[];
}

export interface PullRequestReviewInput {
  pullRequestNumber: number;
}

export interface CommitReviewInput {
  commitSha: string;
}

export interface CodeReviewResult {
  repository_id: string;
  title: string;
  review: string;
  pull_request_number: number | null;
  commit_sha: string | null;
  files: ChangedFile[];
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  repository_ids: string[];
  created_at: string;
  updated_at: string | null;
}

export interface ConversationMessage {
  id: string;
  conversation_id: string;
  role: ChatRole;
  content: string;
  sources: SourceReference[];
  created_at: string;
}

export interface ConversationDetail {
  conversation: Conversation;
  messages: ConversationMessage[];
}

export interface ConversationClearResponse {
  message: string;
  deleted_count: number;
}

export interface ChatResponse {
  conversation: Conversation;
  repository_ids: string[];
  answer: string;
  sources: SourceReference[];
}

export interface AuthProfile {
  uid: string;
  name: string | null;
  email: string | null;
  photoURL: string | null;
  providerId: AuthProviderId;
}

export interface AuthContextValue {
  user: User | null;
  profile: AuthProfile | null;
  loading: boolean;
  idToken: string | null;
  githubAccessToken: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithGitHub: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshIdToken: () => Promise<string | null>;
}

