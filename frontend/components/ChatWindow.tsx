"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, SendHorizontal } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ChatMessage, Repository } from "@/types";

import { MessageBubble } from "./MessageBubble";

interface ChatWindowProps {
  title: string;
  subtitle: string;
  repositories: Repository[];
  messages: ChatMessage[];
  isSending: boolean;
  onSend: (message: string) => Promise<void>;
}

export function ChatWindow({ title, subtitle, repositories, messages, isSending, onSend }: ChatWindowProps) {
  const [draft, setDraft] = useState("");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const message = draft.trim();
    if (!message) {
      return;
    }

    setDraft("");
    await onSend(message);
  }

  return (
    <section className="panel-strong flex h-full min-h-[70vh] flex-col rounded-[1.8rem]">
      <div className="border-b border-white/8 px-6 py-5">
        <p className="text-xs uppercase tracking-[0.28em] text-accent/75">Repository chat</p>
        <h1 className="mt-2 text-2xl font-semibold text-white">{title}</h1>
        <p className="mt-2 text-sm text-muted">{subtitle}</p>
        {repositories.length ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {repositories.map((repository) => (
              <span
                key={repository.id}
                className={cn(
                  "rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-muted-strong",
                )}
              >
                {repository.repo_full_name ?? repository.repo_name}
                {repository.default_branch ? ` - ${repository.default_branch}` : ""}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-white/8 px-4 py-4 sm:px-6">
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
          <div className="panel flex items-end gap-3 rounded-[1.5rem] px-4 py-3 shadow-none">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={
                repositories.length
                  ? "Ask how authentication works, compare modules across repos, or trace where a feature is implemented..."
                  : "Select one or more indexed repositories to start chatting."
              }
              rows={3}
              disabled={!repositories.length}
              className="min-h-24 flex-1 resize-none bg-transparent text-sm text-white outline-none placeholder:text-muted"
            />
            <button
              type="submit"
              disabled={isSending || !draft.trim() || !repositories.length}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-accent text-slate-950 transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
            >
              {isSending ? <LoaderCircle className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
            </button>
          </div>
          <p className="text-xs text-muted">
            Responses are grounded in indexed repository chunks, persist to saved conversations, and include file-level references.
          </p>
        </form>
      </div>
    </section>
  );
}
