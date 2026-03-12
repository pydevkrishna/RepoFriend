"use client";

import Link from "next/link";
import { ArrowUpRight, Github, LoaderCircle, MessageSquareCode, RefreshCcw } from "lucide-react";

import { cn, formatDateTime, getStatusClasses, getStatusLabel } from "@/lib/utils";
import type { IndexingStatus } from "@/types";

type RepoStatus = IndexingStatus | "not_indexed";

interface RepoCardProps {
  title: string;
  subtitle?: string | null;
  description?: string | null;
  repositoryUrl: string;
  defaultBranch?: string | null;
  language?: string | null;
  lastUpdated?: string | null;
  status: RepoStatus;
  indexingProgress?: number | null;
  isPrivate?: boolean | null;
  isBusy?: boolean;
  disableIndexAction?: boolean;
  onIndex?: () => void;
  chatHref?: string;
  summaryHref?: string;
}

function getRepoStatusClasses(status: RepoStatus) {
  if (status === "not_indexed") {
    return "border-white/10 bg-white/5 text-slate-200";
  }

  return getStatusClasses(status);
}

function getRepoStatusLabel(status: RepoStatus) {
  if (status === "not_indexed") {
    return "Not indexed";
  }

  return getStatusLabel(status);
}

export function RepoCard({
  title,
  subtitle,
  description,
  repositoryUrl,
  defaultBranch,
  language,
  lastUpdated,
  status,
  indexingProgress,
  isPrivate,
  isBusy = false,
  disableIndexAction = false,
  onIndex,
  chatHref,
  summaryHref,
}: RepoCardProps) {
  const canChat = status === "completed" && chatHref;
  const indexingInProgress = status === "indexing" || status === "queued";
  const visibilityLabel = typeof isPrivate === "boolean" ? (isPrivate ? "Private repo" : "Public repo") : null;
  const progressValue = Math.max(0, Math.min(100, Math.round(indexingProgress ?? 0)));
  const progressButtonLabel =
    status === "queued" ? `Queued - ${progressValue}%` : status === "indexing" ? `Indexing - ${progressValue}%` : null;

  return (
    <article className="panel rounded-[1.75rem] p-5 transition hover:-translate-y-0.5 hover:border-accent/20">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-muted-strong">
              <Github className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-white">{title}</h3>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-[0.2em] uppercase",
                    getRepoStatusClasses(status),
                  )}
                >
                  {getRepoStatusLabel(status)}
                </span>
              </div>
              {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : null}
            </div>
          </div>

          <p className="min-h-12 text-sm leading-7 text-muted-strong">
            {description || "No repository description available."}
          </p>

          {indexingInProgress ? (
            <div className="space-y-2 rounded-2xl border border-sky-400/15 bg-sky-400/5 px-3 py-3">
              <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.18em] text-sky-200">
                <span>Indexing progress</span>
                <span>{progressValue}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent to-sky-300 transition-[width] duration-500"
                  style={{ width: `${progressValue}%` }}
                />
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2 text-xs text-muted">
            {defaultBranch ? (
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                Branch: {defaultBranch}
              </span>
            ) : null}
            {language ? (
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                Language: {language}
              </span>
            ) : null}
            {visibilityLabel ? (
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">{visibilityLabel}</span>
            ) : null}
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
              Updated: {formatDateTime(lastUpdated)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-4">
        <Link
          href={repositoryUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-white"
        >
          View on GitHub
          <ArrowUpRight className="size-4" />
        </Link>

        <div className="flex flex-wrap gap-2">
          {onIndex ? (
            <button
              type="button"
              onClick={onIndex}
              disabled={isBusy || indexingInProgress || disableIndexAction}
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition",
                indexingInProgress
                  ? "cursor-not-allowed border border-sky-400/20 bg-sky-400/10 text-sky-200"
                  : disableIndexAction
                    ? "cursor-not-allowed border border-white/10 bg-white/5 text-muted"
                    : "border border-white/10 bg-white/5 text-white hover:bg-white/10",
              )}
            >
              {isBusy || indexingInProgress ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <RefreshCcw className="size-4" />
              )}
              {progressButtonLabel ?? (status === "not_indexed" ? "Index repository" : "Reindex")}
            </button>
          ) : null}

          {canChat ? (
            <Link
              href={chatHref}
              className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-2 text-sm font-medium text-accent transition hover:bg-accent/15"
            >
              <MessageSquareCode className="size-4" />
              Open chat
            </Link>
          ) : null}

          {summaryHref ? (
            <Link
              href={summaryHref}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              <ArrowUpRight className="size-4" />
              Summary
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
