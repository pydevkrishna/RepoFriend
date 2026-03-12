"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Github, LoaderCircle } from "lucide-react";

import { consumeRedirectAfterLogin } from "@/lib/auth";

import { useAuth } from "@/hooks/useAuth";

export default function LoginPage() {
  const router = useRouter();
  const { loading, user, signInWithGitHub, signInWithGoogle } = useAuth();
  const [activeProvider, setActiveProvider] = useState<"google" | "github" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      router.replace(consumeRedirectAfterLogin("/dashboard"));
    }
  }, [loading, router, user]);

  async function handleGoogleLogin() {
    try {
      setActiveProvider("google");
      setErrorMessage(null);
      await signInWithGoogle();
      router.replace(consumeRedirectAfterLogin("/dashboard"));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to sign in with Google.");
    } finally {
      setActiveProvider(null);
    }
  }

  async function handleGitHubLogin() {
    try {
      setActiveProvider("github");
      setErrorMessage(null);
      await signInWithGitHub();
      router.replace(consumeRedirectAfterLogin("/dashboard"));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to sign in with GitHub.");
    } finally {
      setActiveProvider(null);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-11rem)] items-center justify-center py-8">
      <div className="panel-strong grid w-full max-w-5xl overflow-hidden rounded-[2rem] lg:grid-cols-[1.05fr_0.95fr]">
        <div className="border-b border-white/8 px-6 py-8 sm:px-10 lg:border-b-0 lg:border-r">
          <p className="text-sm uppercase tracking-[0.34em] text-accent/80">Secure sign-in</p>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-white">Access your repository workspace.</h1>
          <p className="mt-5 max-w-xl text-base leading-8 text-muted-strong">
            Sign in with Firebase Authentication to unlock protected indexing and repository chat routes backed by your
            FastAPI API.
          </p>

          <div className="mt-8 space-y-4 rounded-[1.75rem] border border-white/10 bg-white/4 p-5">
            <div>
              <p className="text-sm font-medium text-white">Why GitHub sign-in matters</p>
              <p className="mt-2 text-sm leading-7 text-muted">
                GitHub auth lets RepoFriend discover repositories directly from your account. Google auth still works for
                secure app access and manual repository indexing by URL.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-muted">Auth</p>
                <p className="mt-2 text-lg font-medium text-white">Firebase</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-muted">Backend</p>
                <p className="mt-2 text-lg font-medium text-white">FastAPI</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-muted">Search</p>
                <p className="mt-2 text-lg font-medium text-white">Qdrant + Gemini</p>
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-8 sm:px-10">
          <div className="mx-auto flex max-w-md flex-col justify-center">
            <p className="text-sm uppercase tracking-[0.28em] text-accent/75">Choose a provider</p>
            <h2 className="mt-3 text-2xl font-semibold text-white">Authenticate to continue</h2>

            <div className="mt-8 space-y-3">
              <button
                type="button"
                onClick={() => void handleGoogleLogin()}
                disabled={Boolean(activeProvider)}
                className="flex w-full items-center justify-center gap-3 rounded-[1.25rem] border border-white/10 bg-white px-4 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {activeProvider === "google" ? <LoaderCircle className="size-4 animate-spin" /> : <span>G</span>}
                Continue with Google
              </button>

              <button
                type="button"
                onClick={() => void handleGitHubLogin()}
                disabled={Boolean(activeProvider)}
                className="flex w-full items-center justify-center gap-3 rounded-[1.25rem] border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-950 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {activeProvider === "github" ? <LoaderCircle className="size-4 animate-spin" /> : <Github className="size-4" />}
                Continue with GitHub
              </button>
            </div>

            {errorMessage ? (
              <div className="mt-4 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                {errorMessage}
              </div>
            ) : null}

            <p className="mt-6 text-sm leading-7 text-muted">
              After sign-in, Firebase ID tokens are attached automatically to every protected backend request through
              the shared API client.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
