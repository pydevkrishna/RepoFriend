"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

import { ProtectedRoute } from "@/components/ProtectedRoute";

export default function ChatRepositoryRedirectPage() {
  const router = useRouter();
  const params = useParams<{ repoId: string }>();

  useEffect(() => {
    router.replace(`/chat?repos=${params.repoId}`);
  }, [params.repoId, router]);

  return (
    <ProtectedRoute>
      <div className="panel flex min-h-[70vh] items-center justify-center rounded-[1.8rem] px-6 py-8 text-sm text-muted">
        Opening workspace...
      </div>
    </ProtectedRoute>
  );
}
