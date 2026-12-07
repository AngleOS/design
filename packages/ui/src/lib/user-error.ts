export const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";
export const DEFAULT_ERROR_MESSAGE = "Something went wrong. Please try again.";
export const LOCAL_SERVICE_UNREACHABLE_MESSAGE = "The local service didn't answer. Try again.";

// The browsers' own messages for a request that never reached the server: Chromium, Safari, and Firefox.
const FETCH_FAILED = /^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource)/i;

function isNavigatorOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Returns `true` when `err` looks like a network failure that never reached the server (rather than an application
 * error or a bug).
 */
export function isNetworkError(err: unknown): boolean {
  if (!(err instanceof TypeError)) return false;
  return FETCH_FAILED.test(err.message) || isNavigatorOffline();
}

export type FormatUserErrorOptions = {
  /** Message shown when the user appears offline or a remote request could not reach the server. */
  offlineMessage?: string;
  /** Message shown when the error carries no usable user-facing text. */
  fallbackMessage?: string;
  /**
   * Set to `true` for requests talking to a local/loopback runtime: a failed transport call means the local service
   * did not answer rather than the user being offline.
   */
  localService?: boolean;
  /** Message shown when `localService` is `true` and the transport fails. */
  localServiceMessage?: string;
};

/**
 * Turns an unknown thrown value into plain, user-facing copy safe for a toast, alert, or status screen.
 *
 * Raw browser fetch rejections (`"Failed to fetch"`, `"Load failed"`, `"NetworkError when attempting to fetch resource."`)
 * are never returned directly to users.
 */
export function formatUserError(err: unknown, options: FormatUserErrorOptions = {}): string {
  const {
    offlineMessage = OFFLINE_MESSAGE,
    fallbackMessage = DEFAULT_ERROR_MESSAGE,
    localService = false,
    localServiceMessage = LOCAL_SERVICE_UNREACHABLE_MESSAGE,
  } = options;

  if (localService && err instanceof TypeError) return localServiceMessage;
  if (!localService && (isNetworkError(err) || (err instanceof TypeError && FETCH_FAILED.test(err.message)))) {
    return offlineMessage;
  }
  if (!localService && isNavigatorOffline()) return offlineMessage;

  if (err instanceof Error) {
    const text = err.message.trim();
    if (!text || FETCH_FAILED.test(text)) return fallbackMessage;
    return text;
  }
  if (typeof err === "string") {
    const text = err.trim();
    if (!text || FETCH_FAILED.test(text)) return fallbackMessage;
    return text;
  }
  return fallbackMessage;
}
