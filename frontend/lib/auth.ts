const GITHUB_ACCESS_TOKEN_KEY = "repofriend.github-access-token";
const REDIRECT_AFTER_LOGIN_KEY = "repofriend.redirect-after-login";

function canUseStorage() {
  return typeof window !== "undefined";
}

export function getStoredGitHubAccessToken() {
  if (!canUseStorage()) {
    return null;
  }

  return window.localStorage.getItem(GITHUB_ACCESS_TOKEN_KEY);
}

export function setStoredGitHubAccessToken(accessToken: string | null) {
  if (!canUseStorage()) {
    return;
  }

  if (accessToken) {
    window.localStorage.setItem(GITHUB_ACCESS_TOKEN_KEY, accessToken);
    return;
  }

  window.localStorage.removeItem(GITHUB_ACCESS_TOKEN_KEY);
}

export function setRedirectAfterLogin(pathname: string) {
  if (!canUseStorage()) {
    return;
  }

  window.sessionStorage.setItem(REDIRECT_AFTER_LOGIN_KEY, pathname);
}

export function consumeRedirectAfterLogin(defaultPath = "/dashboard") {
  if (!canUseStorage()) {
    return defaultPath;
  }

  const value = window.sessionStorage.getItem(REDIRECT_AFTER_LOGIN_KEY);
  if (!value) {
    return defaultPath;
  }

  window.sessionStorage.removeItem(REDIRECT_AFTER_LOGIN_KEY);
  return value;
}

export function isProtectedPath(pathname: string) {
  return pathname.startsWith("/dashboard") || pathname.startsWith("/chat");
}
