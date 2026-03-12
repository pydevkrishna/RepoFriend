"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { setRedirectAfterLogin } from "@/lib/auth";

import { useAuth } from "@/hooks/useAuth";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      setRedirectAfterLogin(pathname);
      router.replace("/login");
    }
  }, [loading, pathname, router, user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6">
        <div className="panel w-full max-w-md rounded-3xl px-6 py-8 text-center">
          <p className="text-sm uppercase tracking-[0.32em] text-accent/75">RepoFriend</p>
          <h2 className="mt-3 text-2xl font-semibold text-white">Verifying your session</h2>
          <p className="mt-3 text-sm text-muted">
            Secure repository access requires a valid Firebase session and backend token.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
