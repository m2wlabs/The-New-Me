const STORAGE_KEY = "tnm-ai-session";
const SESSION_EVENT = "tnm-ai-session-change";
export const DEFAULT_AI_SESSION = "default";

/** The AI Coach keeps one active conversation; the floating island shares it. */
export function readAiSession(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_AI_SESSION;
  } catch {
    return DEFAULT_AI_SESSION;
  }
}

export function writeAiSession(id: string) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* storage unavailable */
  }
  try {
    window.dispatchEvent(new CustomEvent<string>(SESSION_EVENT, { detail: id }));
  } catch {
    /* no window */
  }
}

/** Keeps the floating composer on the same conversation as the AI Coach page. */
export function onAiSessionChange(cb: (id: string) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (event: Event) => {
    const id = (event as CustomEvent<string>).detail;
    cb(id || readAiSession());
  };
  window.addEventListener(SESSION_EVENT, handler);
  return () => window.removeEventListener(SESSION_EVENT, handler);
}

export function newAiSessionId(): string {
  const uuid =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `chat-${uuid}`;
}
