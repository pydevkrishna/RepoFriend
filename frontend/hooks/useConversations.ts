"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { clearConversationHistory, fetchConversation, fetchConversations } from "@/lib/api";

import { useAuth } from "./useAuth";

export function useConversations(activeConversationId?: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const conversationsQuery = useQuery({
    queryKey: ["conversations", user?.uid],
    queryFn: fetchConversations,
    enabled: Boolean(user),
  });

  const conversationDetailQuery = useQuery({
    queryKey: ["conversation", activeConversationId],
    queryFn: () => fetchConversation(activeConversationId!),
    enabled: Boolean(user && activeConversationId),
  });

  const clearHistoryMutation = useMutation({
    mutationFn: clearConversationHistory,
    onSuccess: async () => {
      queryClient.setQueryData(["conversations", user?.uid], []);
      queryClient.removeQueries({ queryKey: ["conversation"] });
      await queryClient.invalidateQueries({ queryKey: ["conversations", user?.uid] });
    },
  });

  return {
    conversationsQuery,
    conversationDetailQuery,
    clearHistoryMutation,
  };
}
