"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Coffee, LogOut, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";

import { useAuth } from "@/hooks/useAuth";

export function Navbar() {
  const pathname = usePathname();
  const { profile, user, signOutUser } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-slate-950/65 backdrop-blur-xl">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link href="/" className="group flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
              <Sparkles className="size-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-accent/70">AI Repo Analysis</p>
              <p className="text-lg font-semibold text-white">RepoFriend</p>
            </div>
          </Link>

          {user ? (
            <nav className="hidden items-center gap-2 md:flex">
              <Link
                href="/dashboard"
                className={cn(
                  "rounded-full px-4 py-2 text-sm text-muted transition hover:bg-white/5 hover:text-white",
                  pathname.startsWith("/dashboard") && "bg-white/7 text-white",
                )}
              >
                Dashboard
              </Link>
              <Link
                href="/chat"
                className={cn(
                  "rounded-full px-4 py-2 text-sm text-muted transition hover:bg-white/5 hover:text-white",
                  pathname.startsWith("/chat") && "bg-white/7 text-white",
                )}
              >
                Chat
              </Link>
            </nav>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/support"
            className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-2 text-sm font-medium text-accent transition hover:bg-accent/15"
          >
            <Coffee className="size-4" />
            Buy me a coffee
          </Link>
          {user ? (
            <>
              <div className="flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-2 py-2">
                <div className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-accent/80 to-sky-400/80 text-sm font-semibold text-slate-950">
                  {profile?.name?.[0] ?? profile?.email?.[0] ?? "U"}
                </div>
                <div className="hidden pr-2 sm:block">
                  <p className="text-sm font-medium text-white">{profile?.name ?? "RepoFriend User"}</p>
                  <p className="text-xs text-muted">{profile?.email ?? "Authenticated with Firebase"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="rounded-full p-2 text-muted transition hover:bg-white/8 hover:text-white"
                  aria-label="Sign out"
                >
                  <LogOut className="size-4" />
                </button>
              </div>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-full border border-accent/20 bg-accent/10 px-4 py-2 text-sm font-medium text-accent transition hover:bg-accent/15"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
