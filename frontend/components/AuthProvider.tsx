"use client";

import {
  GithubAuthProvider,
  onIdTokenChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { createContext, useEffect, useState } from "react";

import { getStoredGitHubAccessToken, setStoredGitHubAccessToken } from "@/lib/auth";
import {
  auth,
  ensureFirebasePersistence,
  githubProvider,
  googleProvider,
} from "@/lib/firebase";
import type { AuthContextValue, AuthProfile } from "@/types";

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthContextValue["user"]>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [githubAccessToken, setGithubAccessToken] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    void ensureFirebasePersistence();

    const unsubscribe = onIdTokenChanged(auth, async (nextUser) => {
      if (!isMounted) {
        return;
      }

      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setIdToken(null);
        setGithubAccessToken(null);
        setStoredGitHubAccessToken(null);
        setLoading(false);
        return;
      }

      const providerIds = nextUser.providerData.map((provider) => provider.providerId);
      const token = await nextUser.getIdToken();
      if (!isMounted) {
        return;
      }

      const storedGithubToken = providerIds.includes("github.com")
        ? getStoredGitHubAccessToken()
        : null;

      if (!providerIds.includes("github.com")) {
        setStoredGitHubAccessToken(null);
      }

      setUser(nextUser);
      setProfile({
        uid: nextUser.uid,
        name: nextUser.displayName,
        email: nextUser.email,
        photoURL: nextUser.photoURL,
        providerId: providerIds.includes("github.com")
          ? "github.com"
          : providerIds.includes("google.com")
            ? "google.com"
            : null,
      });
      setIdToken(token);
      setGithubAccessToken(storedGithubToken);
      setLoading(false);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  async function signInWithGoogle() {
    await ensureFirebasePersistence();
    const result = await signInWithPopup(auth, googleProvider);

    setStoredGitHubAccessToken(null);
    setGithubAccessToken(null);
    setIdToken(await result.user.getIdToken());
  }

  async function signInWithGitHub() {
    await ensureFirebasePersistence();
    const result = await signInWithPopup(auth, githubProvider);
    const credential = GithubAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;

    // Firebase does not expose the OAuth token after a full reload, so keep it for repo discovery.
    setStoredGitHubAccessToken(accessToken);
    setGithubAccessToken(accessToken);
    setIdToken(await result.user.getIdToken());
  }

  async function signOutUser() {
    setStoredGitHubAccessToken(null);
    await signOut(auth);
  }

  async function refreshIdToken() {
    if (!auth.currentUser) {
      setIdToken(null);
      return null;
    }

    const token = await auth.currentUser.getIdToken(true);
    setIdToken(token);
    return token;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        idToken,
        githubAccessToken,
        signInWithGoogle,
        signInWithGitHub,
        signOutUser,
        refreshIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
