const STORAGE_KEY = "tnm-ai-session";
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
}

export function newAiSessionId(): string {
  const uuid =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `chat-${uuid}`;
}
