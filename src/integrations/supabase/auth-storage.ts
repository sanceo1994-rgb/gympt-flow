const AUTH_WINDOW_ID_KEY = "gympt-auth-window-id";

export function isMobileBrowser() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function getBrowserStorage() {
  if (typeof window === "undefined") return undefined;
  if (!isMobileBrowser()) return window.sessionStorage;

  try {
    const key = "__gympt_storage_probe__";
    window.localStorage.setItem(key, key);
    window.localStorage.removeItem(key);
    return window.localStorage;
  } catch {
    return window.sessionStorage;
  }
}

export function getDesktopAuthStorageKey() {
  if (typeof window === "undefined" || isMobileBrowser() || !import.meta.env.DEV) {
    return undefined;
  }

  let windowId = window.sessionStorage.getItem(AUTH_WINDOW_ID_KEY);
  if (!windowId) {
    windowId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.sessionStorage.setItem(AUTH_WINDOW_ID_KEY, windowId);
  }

  return `gympt-auth-${windowId}`;
}
