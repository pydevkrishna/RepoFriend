"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types";

interface MessageBubbleProps {
  message: ChatMessage;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isAssistant = message.role === "assistant";

  return (
    <div className={cn("flex w-full", isAssistant ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-3xl rounded-[1.6rem] border px-5 py-4 shadow-[0_24px_70px_rgba(0,0,0,0.18)]",
          isAssistant
            ? "border-white/10 bg-white/5 text-slate-100"
            : "border-accent/20 bg-accent/12 text-white",
          message.error && "border-rose-400/20 bg-rose-400/10 text-rose-100",
        )}
      >
        <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.24em] text-muted">
          <span>{isAssistant ? "RepoFriend" : "You"}</span>
          {message.pending ? <span className="text-accent">Working...</span> : null}
        </div>

        {isAssistant ? (
          <div className="markdown text-sm">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code({ className, children, ...props }) {
                  return (
                    <code className={className} {...props}>
                      {children}
                    </code>
                  );
                },
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-7">{message.content}</p>
        )}

        {message.sources?.length ? (
          <div className="mt-4 space-y-2 border-t border-white/8 pt-4">
            <p className="text-xs uppercase tracking-[0.22em] text-muted">References</p>
            <div className="flex flex-wrap gap-2">
              {message.sources.map((source, index) => (
                <div
                  key={`${source.repository_id ?? "repo"}-${source.file_path}-${source.function_name ?? "module"}-${index}`}
                  className="rounded-2xl border border-white/10 bg-slate-950/50 px-3 py-2 text-xs text-muted-strong"
                >
                  {source.repository_name ? <p className="mb-1 font-medium text-accent">{source.repository_name}</p> : null}
                  <p className="font-medium text-white">{source.file_path}</p>
                  <p>
                    {source.function_name ?? "module"} - {source.language}
                    {source.start_line && source.end_line ? ` - lines ${source.start_line}-${source.end_line}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
