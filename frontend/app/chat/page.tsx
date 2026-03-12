"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import { ChatWindow } from "@/components/ChatWindow";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Sidebar } from "@/components/Sidebar";
import { useChat } from "@/hooks/useChat";
import { useConversations } from "@/hooks/useConversations";
import { useRepos } from "@/hooks/useRepos";
import { createMessageId } from "@/lib/utils";
import type { ChatMessage, ConversationMessage, Repository } from "@/types";

function buildWelcomeMessage(repositories: Repository[]): ChatMessage {
  const repositoryLabel =
    repositories.length === 1
      ? repositories[0].repo_full_name ?? repositories[0].repo_name
      : `${repositories.length} repositories`;

  return {
    id: createMessageId("welcome"),
    role: "assistant",
    content: `Ask me anything about ${repositoryLabel}. I will answer only from indexed repository context and cite the relevant files when they are available.`,
    createdAt: new Date().toISOString(),
  };
}

function buildEmptyWorkspaceMessage(): ChatMessage {
  return {
    id: createMessageId("workspace"),
    role: "assistant",
    content: "Select one or more indexed repositories from the sidebar to open a workspace, then ask architecture, implementation, or change-tracing questions.",
    createdAt: new Date().toISOString(),
  };
}

function toChatMessages(messages: ConversationMessage[]): ChatMessage[] {
  return messages.map((message) => ({
    id: message.id,
    role: message.role,
    content: message.content,
    sources: message.sources,
    createdAt: message.created_at,
  }));
}

function buildWorkspaceRoute(conversationId: string | null, repositoryIds: string[]) {
  const searchParams = new URLSearchParams();
  if (conversationId) {
    searchParams.set("conversation", conversationId);
  }
  if (repositoryIds.length) {
    searchParams.set("repos", repositoryIds.join(","));
  }

  const query = searchParams.toString();
  return query ? `/chat?${query}` : "/chat";
}

function ChatWorkspaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { repositoriesQuery } = useRepos();

  const requestedConversationId = searchParams.get("conversation");
  const requestedRepositoryIds = useMemo(
    () =>
      searchParams
        .get("repos")
        ?.split(",")
        .map((value) => value.trim())
        .filter(Boolean) ?? [],
    [searchParams],
  );

  const [activeConversationId, setActiveConversationId] = useState<string | null>(requestedConversationId);
  const [selectedRepositoryIds, setSelectedRepositoryIds] = useState<string[]>(requestedRepositoryIds);

  useEffect(() => {
    setActiveConversationId(requestedConversationId);
  }, [requestedConversationId]);

  useEffect(() => {
    if (!requestedConversationId) {
      setSelectedRepositoryIds(requestedRepositoryIds);
    }
  }, [requestedConversationId, requestedRepositoryIds]);

  const { conversationsQuery, conversationDetailQuery, clearHistoryMutation } = useConversations(activeConversationId);

  useEffect(() => {
    if (activeConversationId && conversationDetailQuery.data) {
      setSelectedRepositoryIds(conversationDetailQuery.data.conversation.repository_ids);
    }
  }, [activeConversationId, conversationDetailQuery.data]);

  const selectedRepositories = useMemo(() => {
    const repositories = repositoriesQuery.data ?? [];
    const repositoryMap = new Map(repositories.map((repository) => [repository.id, repository]));
    return selectedRepositoryIds
      .map((repositoryId) => repositoryMap.get(repositoryId))
      .filter((repository): repository is Repository => Boolean(repository));
  }, [repositoriesQuery.data, selectedRepositoryIds]);

  const initialMessages = useMemo(() => {
    if (activeConversationId && conversationDetailQuery.data) {
      return toChatMessages(conversationDetailQuery.data.messages);
    }

    if (!selectedRepositories.length) {
      return [buildEmptyWorkspaceMessage()];
    }

    return [buildWelcomeMessage(selectedRepositories)];
  }, [activeConversationId, conversationDetailQuery.data, selectedRepositories]);

  const { messages, isSending, sendMessage } = useChat({
    conversationId: activeConversationId,
    repositoryIds: selectedRepositoryIds,
    initialMessages,
    onResponse: async (response) => {
      setActiveConversationId(response.conversation.id);
      setSelectedRepositoryIds(response.repository_ids);
      router.replace(buildWorkspaceRoute(response.conversation.id, response.repository_ids), { scroll: false });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      await queryClient.invalidateQueries({ queryKey: ["conversation", response.conversation.id] });
    },
  });

  function handleStartNewChat() {
    setActiveConversationId(null);
    router.replace(buildWorkspaceRoute(null, selectedRepositoryIds), { scroll: false });
  }

  async function handleClearConversationHistory() {
    if (!conversationsQuery.data?.length) {
      return;
    }

    const confirmed = window.confirm("Clear all saved conversation history? This cannot be undone.");
    if (!confirmed) {
      return;
    }

    await clearHistoryMutation.mutateAsync();
    setActiveConversationId(null);
    router.replace(buildWorkspaceRoute(null, selectedRepositoryIds), { scroll: false });
    queryClient.removeQueries({ queryKey: ["conversation"] });
  }

  function handleSelectConversation(conversationId: string) {
    setActiveConversationId(conversationId);
    router.replace(buildWorkspaceRoute(conversationId, []), { scroll: false });
  }

  function handleToggleRepository(repositoryId: string) {
    setActiveConversationId(null);
    setSelectedRepositoryIds((currentIds) => {
      const nextIds = currentIds.includes(repositoryId)
        ? currentIds.filter((currentId) => currentId !== repositoryId)
        : [...currentIds, repositoryId];
      router.replace(buildWorkspaceRoute(null, nextIds), { scroll: false });
      return nextIds;
    });
  }

  const workspaceTitle = activeConversationId && conversationDetailQuery.data?.conversation.title
    ? conversationDetailQuery.data.conversation.title
    : selectedRepositories.length === 1
      ? selectedRepositories[0].repo_full_name ?? selectedRepositories[0].repo_name
      : selectedRepositories.length > 1
        ? `Multi-repo workspace (${selectedRepositories.length})`
        : "New workspace";

  const workspaceSubtitle = activeConversationId
    ? "Reopen saved conversations or continue the current workspace with grounded repository context."
    : "Select one or more indexed repositories, then ask grounded questions across the selected workspace.";

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="h-full min-h-[70vh]">
        <Sidebar
          repositories={repositoriesQuery.data ?? []}
          conversations={conversationsQuery.data ?? []}
          selectedRepositoryIds={selectedRepositoryIds}
          currentConversationId={activeConversationId ?? undefined}
          onToggleRepository={handleToggleRepository}
          onSelectConversation={handleSelectConversation}
          onStartNewChat={handleStartNewChat}
          onClearConversationHistory={() => void handleClearConversationHistory()}
          isClearingHistory={clearHistoryMutation.isPending}
        />
      </div>

      {repositoriesQuery.isLoading || (activeConversationId ? conversationDetailQuery.isLoading : false) ? (
        <div className="panel flex min-h-[70vh] items-center justify-center rounded-[1.8rem] px-6 py-8 text-sm text-muted">
          Loading workspace...
        </div>
      ) : (
        <ChatWindow
          title={workspaceTitle}
          subtitle={workspaceSubtitle}
          repositories={selectedRepositories}
          messages={messages}
          isSending={isSending}
          onSend={sendMessage}
        />
      )}
    </div>
  );
}

export default function ChatWorkspacePage() {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <div className="panel flex min-h-[70vh] items-center justify-center rounded-[1.8rem] px-6 py-8 text-sm text-muted">
            Loading workspace...
          </div>
        }
      >
        <ChatWorkspaceContent />
      </Suspense>
    </ProtectedRoute>
  );
}
