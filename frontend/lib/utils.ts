import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

import type { IndexingStatus } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return "Not available";
  }

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function getStatusLabel(status: IndexingStatus) {
  switch (status) {
    case "completed":
      return "Indexed";
    case "indexing":
      return "Indexing";
    case "queued":
      return "Queued";
    case "failed":
      return "Failed";
    default:
      return "Unknown";
  }
}

export function getStatusClasses(status: IndexingStatus) {
  switch (status) {
    case "completed":
      return "border-emerald-400/20 bg-emerald-400/10 text-emerald-200";
    case "indexing":
    case "queued":
      return "border-sky-400/20 bg-sky-400/10 text-sky-200";
    case "failed":
      return "border-rose-400/20 bg-rose-400/10 text-rose-200";
    default:
      return "border-white/10 bg-white/5 text-slate-200";
  }
}

export function normalizeRepositoryUrl(value: string) {
  const trimmed = value.trim().replace(/\.git$/, "").replace(/\/$/, "");
  if (!trimmed) {
    return "";
  }

  if (!trimmed.includes("://")) {
    return `https://github.com/${trimmed.replace(/^\/+/, "")}`;
  }

  return trimmed;
}

export function createMessageId(prefix: string) {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
}

