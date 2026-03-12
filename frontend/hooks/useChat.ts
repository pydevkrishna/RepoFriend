"use client";

import { useMutation } from "@tanstack/react-query";
import { startTransition, useEffect, useState } from "react";

import { chatWithRepository } from "@/lib/api";
import { createMessageId } from "@/lib/utils";
import type { ChatMessage, ChatResponse } from "@/types";

interface UseChatOptions {
  repositoryId?: string;
  repositoryIds?: string[];
  conversationId?: string | null;
  initialMessages?: ChatMessage[];
  onResponse?: (response: ChatResponse) => void;
}

export function useChat({
  repositoryId,
  repositoryIds = [],
  conversationId,
  initialMessages = [],
  onResponse,
}: UseChatOptions) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  const chatMutation = useMutation({
    mutationFn: (question: string) =>
      chatWithRepository({
        repositoryId,
        repositoryIds,
        conversationId: conversationId ?? undefined,
        question,
      }),
  });

  async function sendMessage(question: string) {
    const trimmedQuestion = question.trim();
    if (!trimmedQuestion || chatMutation.isPending) {
      return;
    }

    const userMessage: ChatMessage = {
      id: createMessageId("user"),
      role: "user",
      content: trimmedQuestion,
      createdAt: new Date().toISOString(),
    };

    const pendingAssistantMessage: ChatMessage = {
      id: createMessageId("assistant"),
      role: "assistant",
      content: "Searching the repository context...",
      pending: true,
      createdAt: new Date().toISOString(),
    };

    // Transition the optimistic UI work so typing and scrolling stay responsive.
    startTransition(() => {
      setMessages((currentMessages) => [...currentMessages, userMessage, pendingAssistantMessage]);
    });

    try {
      const response = await chatMutation.mutateAsync(trimmedQuestion);
      onResponse?.(response);

      startTransition(() => {
        setMessages((currentMessages) =>
          currentMessages.map((message) =>
            message.id === pendingAssistantMessage.id
              ? {
                  ...message,
                  content: response.answer,
                  sources: response.sources,
                  pending: false,
                }
              : message,
          ),
        );
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unable to get a repository answer.";

      startTransition(() => {
        setMessages((currentMessages) =>
          currentMessages.map((message) =>
            message.id === pendingAssistantMessage.id
              ? {
                  ...message,
                  content: detail,
                  error: true,
                  pending: false,
                }
              : message,
          ),
        );
      });
    }
  }

  return {
    messages,
    isSending: chatMutation.isPending,
    sendMessage,
    setMessages,
  };
}
