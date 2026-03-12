"use client";

import Link from "next/link";
import {
  ArrowRight,
  DatabaseZap,
  GitBranchPlus,
  GitCommitHorizontal,
  GitPullRequest,
  History,
  MessageSquareCode,
  RefreshCcw,
  ShieldCheck,
} from "lucide-react";

import { useAuth } from "@/hooks/useAuth";

const launchUpdates = [
  {
    eyebrow: "Webhook sync",
    title: "Reindex only what changed",
    description:
      "RepoFriend can now follow GitHub pushes and update only the files that moved, instead of burning time and quota on a full repo pass.",
    icon: RefreshCcw,
  },
  {
    eyebrow: "PR reviewer",
    title: "Read a diff before you merge",
    description:
      "Open a pull request review straight from repository insights and get practical findings, risks, and follow-up suggestions grounded in the changed files.",
    icon: GitPullRequest,
  },
  {
    eyebrow: "Commit reviewer",
    title: "Inspect one commit in isolation",
    description:
      "Review a single commit when you need to understand a risky change, a rollback candidate, or a suspicious patch without diffing the whole branch.",
    icon: GitCommitHorizontal,
  },
  {
    eyebrow: "Workspace memory",
    title: "Pick up where you left off",
    description:
      "Saved conversations and multi-repo chat make the workspace feel less like a demo and more like a tool you can actually return to.",
    icon: History,
  },
];

const capabilities = [
  {
    title: "Grounded repo chat",
    description:
      "Ask where something lives, how data flows, or why a module exists. Answers stay tied to retrieved source files instead of drifting into guesswork.",
    icon: MessageSquareCode,
  },
  {
    title: "Firebase-protected workspace",
    description:
      "Google and GitHub login feed signed tokens into the backend, so repository actions and chat stay behind authenticated API calls.",
    icon: ShieldCheck,
  },
  {
    title: "Vector search with citations",
    description:
      "Code is chunked, embedded, stored in Qdrant, and pulled back into context with file paths and function-level references before the model answers.",
    icon: DatabaseZap,
  },
  {
    title: "Branch-aware indexing",
    description:
      "Index a specific branch, keep track of the last synced commit, and let webhook-driven updates refresh only the files that changed on that branch.",
    icon: GitBranchPlus,
  },
];

const marqueeWords = [
  "CHAT WITH CODE",
  "REVIEW PRS",
  "FOLLOW PUSHES",
  "TRACE FILES",
  "SAVE THREADS",
  "COMPARE CHANGES",
];

export default function HomePage() {
  const { user } = useAuth();

  return (
    <div className="space-y-8 pb-14 pt-6">
      <section className="panel-strong relative overflow-hidden rounded-[2.2rem] px-6 py-10 sm:px-10 sm:py-14">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-[radial-gradient(circle_at_top_left,rgba(88,213,186,0.18),transparent_55%),radial-gradient(circle_at_top_right,rgba(56,189,248,0.16),transparent_45%)]" />
        <div className="pointer-events-none absolute inset-x-0 top-6">
          <div className="headline-marquee">
            <div className="headline-marquee-track">
              {[...marqueeWords, ...marqueeWords].map((word, index) => (
                <span key={`${word}-${index}`} className="headline-marquee-word">
                  {word}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="relative grid gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:items-end">
          <div className="max-w-3xl">
            <p className="text-sm uppercase tracking-[0.34em] text-accent/80">AI-Powered GitHub Analysis</p>
            <h1 className="mt-8 max-w-4xl text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-[5.3rem] lg:leading-[0.94]">
              Talk to a codebase
              <span className="hero-accent-text block">like it already knows your questions.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-muted-strong sm:text-lg">
              RepoFriend reads the repo, keeps up with new pushes, and answers with file-level grounding. You can chat,
              review a PR, inspect a single commit, or jump back into saved threads without losing the trail.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={user ? "/dashboard" : "/login"}
                className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-accent-strong"
              >
                {user ? "Open workspace" : "Sign in to start"}
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="#whats-new"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10"
              >
                See what changed
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-2">
              {["Multi-repo chat", "Incremental sync", "PR + commit review", "2 repos per UTC day"].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs uppercase tracking-[0.18em] text-muted-strong"
                >
                  {item}
                </span>
              ))}
            </div>

            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
              Current free-tier guardrail: each account can queue up to 2 repositories per UTC day while the project runs
              on shared infrastructure.
            </p>
          </div>

          <div className="grid gap-4">
            <article className="interactive-card relative overflow-hidden rounded-[1.7rem] border border-white/10 bg-slate-950/60 p-5">
              <p className="text-xs uppercase tracking-[0.28em] text-accent/80">Now live</p>
              <div className="mt-4 space-y-4">
                <div className="rounded-[1.25rem] border border-accent/20 bg-accent/10 p-4">
                  <p className="text-sm font-medium text-white">GitHub pushes can trigger incremental sync</p>
                  <p className="mt-2 text-sm leading-7 text-muted-strong">
                    The backend tracks the last indexed commit and re-embeds only the files that changed on the tracked
                    branch.
                  </p>
                </div>
                <div className="rounded-[1.25rem] border border-amber-300/20 bg-amber-300/10 p-4">
                  <p className="text-sm font-medium text-white">Fair-use limit on the current free setup</p>
                  <p className="mt-2 text-sm leading-7 text-muted-strong">
                    Each account can start indexing up to 2 repositories per UTC day. Reopening chat and reviewing code
                    are unaffected.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-[1.25rem] border border-white/10 bg-white/5 p-4">
                    <p className="text-3xl font-semibold text-white">15</p>
                    <p className="mt-2 text-sm leading-7 text-muted">Default retrieval chunks pulled into each answer.</p>
                  </div>
                  <div className="rounded-[1.25rem] border border-white/10 bg-white/5 p-4">
                    <p className="text-3xl font-semibold text-white">PR + Commit</p>
                    <p className="mt-2 text-sm leading-7 text-muted">
                      Dedicated review flows now sit beside repository summaries.
                    </p>
                  </div>
                </div>
              </div>
            </article>

            <div className="grid gap-4 md:grid-cols-2">
              <article className="interactive-card rounded-[1.45rem] border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-accent/75">RAG flow</p>
                <p className="mt-3 text-lg font-medium text-white">{"Clone -> diff -> chunk -> retrieve -> answer"}</p>
                <p className="mt-2 text-sm leading-7 text-muted-strong">
                  The model still answers from retrieved code context, not from a loose summary of the repository.
                </p>
              </article>
              <article className="interactive-card rounded-[1.45rem] border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-accent/75">Workspace feel</p>
                <p className="mt-3 text-lg font-medium text-white">Saved threads + repo insights</p>
                <p className="mt-2 text-sm leading-7 text-muted-strong">
                  The homepage now matches the product better: this is no longer just a one-shot chat interface.
                </p>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section id="whats-new" className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-accent/75">What changed</p>
            <h2 className="mt-2 text-2xl font-semibold text-white sm:text-3xl">Recent upgrades that make it feel real</h2>
          </div>
          <p className="max-w-xl text-sm leading-7 text-muted">
            The platform is no longer only about asking one repository a question. It can now stay in sync, remember
            context, and review code changes in a more realistic workflow.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {launchUpdates.map((update) => {
            const Icon = update.icon;

            return (
              <article key={update.title} className="interactive-card rounded-[1.65rem] border border-white/10 bg-panel p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs uppercase tracking-[0.24em] text-accent/75">{update.eyebrow}</span>
                  <div className="flex size-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-accent">
                    <Icon className="size-5" />
                  </div>
                </div>
                <h3 className="mt-5 text-xl font-semibold text-white">{update.title}</h3>
                <p className="mt-3 text-sm leading-7 text-muted-strong">{update.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {capabilities.map((feature) => {
          const Icon = feature.icon;

          return (
            <article key={feature.title} className="interactive-card rounded-[1.75rem] border border-white/10 bg-panel p-5">
              <div className="flex size-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-accent">
                <Icon className="size-5" />
              </div>
              <h2 className="mt-5 text-lg font-semibold text-white">{feature.title}</h2>
              <p className="mt-3 text-sm leading-7 text-muted-strong">{feature.description}</p>
            </article>
          );
        })}
      </section>
    </div>
  );
}
