"use client";

import { FolderGit2, MessageSquareText, Plus, Trash2 } from "lucide-react";

import { cn, getStatusClasses, getStatusLabel } from "@/lib/utils";
import type { Conversation, Repository } from "@/types";

interface SidebarProps {
  repositories: Repository[];
  conversations: Conversation[];
  selectedRepositoryIds: string[];
  currentConversationId?: string;
  onToggleRepository: (repositoryId: string) => void;
  onSelectConversation: (conversationId: string) => void;
  onStartNewChat: () => void;
  onClearConversationHistory: () => void;
  isClearingHistory?: boolean;
}

export function Sidebar({
  repositories,
  conversations,
  selectedRepositoryIds,
  currentConversationId,
  onToggleRepository,
  onSelectConversation,
  onStartNewChat,
  onClearConversationHistory,
  isClearingHistory = false,
}: SidebarProps) {
  const indexedRepositories = repositories.filter((repository) => repository.indexing_status === "completed");

  return (
    <aside className="panel-strong flex h-full flex-col rounded-[1.75rem] p-4">
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/8 pb-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-accent/75">Workspace</p>
          <h2 className="mt-2 text-xl font-semibold text-white">Saved chats</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClearConversationHistory}
            disabled={!conversations.length || isClearingHistory}
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm text-muted transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="size-4" />
            {isClearingHistory ? "Clearing..." : "Clear history"}
          </button>
          <button
            type="button"
            onClick={onStartNewChat}
            className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-3 py-2 text-sm text-accent transition hover:bg-accent/15"
          >
            <Plus className="size-4" />
            New
          </button>
        </div>
      </div>

      <div className="space-y-6">
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.22em] text-muted">Conversations</p>
            <span className="text-xs text-muted">{conversations.length}</span>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {conversations.length ? (
              conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => onSelectConversation(conversation.id)}
                  className={cn(
                    "w-full rounded-2xl border px-4 py-3 text-left transition",
                    conversation.id === currentConversationId
                      ? "border-accent/25 bg-accent/10"
                      : "border-white/8 bg-white/4 hover:border-white/14 hover:bg-white/6",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-muted">
                      <MessageSquareText className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium text-white">{conversation.title}</p>
                      <p className="mt-1 text-xs text-muted">
                        {conversation.repository_ids.length} repo{conversation.repository_ids.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                </button>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-white/3 px-4 py-4 text-sm text-muted">
                No saved conversations yet. Start a workspace and your chats will appear here.
              </div>
            )}
          </div>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.22em] text-muted">Indexed repositories</p>
            <span className="text-xs text-muted">{indexedRepositories.length}</span>
          </div>
          <div className="max-h-[26rem] space-y-2 overflow-y-auto pr-1">
            {indexedRepositories.length ? (
              indexedRepositories.map((repository) => {
                const selected = selectedRepositoryIds.includes(repository.id);

                return (
                  <button
                    key={repository.id}
                    type="button"
                    onClick={() => onToggleRepository(repository.id)}
                    className={cn(
                      "w-full rounded-2xl border px-4 py-3 text-left transition",
                      selected
                        ? "border-accent/25 bg-accent/10"
                        : "border-white/8 bg-white/4 hover:border-white/14 hover:bg-white/6",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-muted">
                        <FolderGit2 className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-medium text-white">
                            {repository.repo_full_name ?? repository.repo_name}
                          </p>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em]",
                              getStatusClasses(repository.indexing_status),
                            )}
                          >
                            {getStatusLabel(repository.indexing_status)}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-muted">{repository.default_branch ?? "default branch"}</p>
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-white/3 px-4 py-4 text-sm text-muted">
                Index a repository from the dashboard before opening a multi-repo workspace.
              </div>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
