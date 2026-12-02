import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "../lib/api";
import type { AiSuggestedAction } from "../lib/api";
import { isProviderReady, streamPlannerChat } from "../lib/aiEngine";
import { onAiSessionChange, readAiSession } from "../lib/aiSession";
import { parseStructuredOutput } from "../lib/aiParser";
import {
  speakText,
  startListening,
  type ListenHandle,
  type SpeakHandle,
} from "../lib/voiceEngine";
import {
  useAiConfig,
  useAiDrawer,
  useAiMessages,
  useApplyAiAction,
  useSaveAiConfig,
  useTasks,
} from "../lib/hooks";
import { AddProviderModal } from "./AiWidgets";
import { MarkdownRich } from "../pages/ai";
import ScrollArea from "./ScrollArea";
import { Icon } from "./ui";

const SUGGESTIONS = [
  { icon: "listChecks", label: "Plan focus order", prompt: "Recommend my best focus order for today based on priorities and deadlines." },
  { icon: "calendar", label: "Reschedule overdue", prompt: "Review my overdue tasks and propose concrete reschedules." },
  { icon: "clock", label: "Summarize my day", prompt: "Summarize today's progress, tracked time, and what remains." },
];

const SCREEN_LABEL: Record<string, string> = {
  "/": "Today",
  "/today": "Today",
  "/routines": "Routines",
  "/goals": "Goals",
  "/money": "Money",
  "/reports": "Reports",
  "/ai": "AI Coach",
  "/settings": "Settings",
};

export function AiFloatingIsland() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { open, request, openAi, closeAi, clearRequest } = useAiDrawer();

  const { data: config } = useAiConfig();
  const saveConfig = useSaveAiConfig();
  const { data: messages = [] } = useAiMessages();
  const { data: tasks = [] } = useTasks();
  const applyAction = useApplyAiAction();

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [appliedKeys, setAppliedKeys] = useState<Record<string, boolean>>({});
  const [showThread, setShowThread] = useState(false);
  const [expandedHeight, setExpandedHeight] = useState(158);
  const [settled, setSettled] = useState(false);
  const [composerNode, setComposerNode] = useState<HTMLDivElement | null>(null);
  const [sessionId, setSessionId] = useState<string>(() => readAiSession());

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listenRef = useRef<ListenHandle | null>(null);
  const speakRef = useRef<SpeakHandle | null>(null);
  const autoOpenedAiPage = useRef(false);

  const providers = config?.providers ?? [];
  const enabledProviders = providers.filter((p) => isProviderReady(p));
  const activeProvider =
    enabledProviders.find((p) => p.id === config?.activeProviderId) ?? enabledProviders[0];
  const connected = Boolean(activeProvider);
  const voice = config?.voice;

  const today = api.todayLocal();
  const todayOpenCount = useMemo(
    () => tasks.filter((t) => String(t.planned_date) === today && t.status !== "done").length,
    [tasks, today],
  );

  const sessionMsgs = useMemo(
    () => messages.filter((m) => String(m.session_id || "default") === sessionId),
    [messages, sessionId],
  );
  const lastAssistant = useMemo(() => {
    for (let i = sessionMsgs.length - 1; i >= 0; i--) {
      if (sessionMsgs[i].role === "assistant") return sessionMsgs[i];
    }
    return null;
  }, [sessionMsgs]);
  const conversationStarted = sessionMsgs.length > 0 || sending || Boolean(pendingPrompt);

  // The card unmounts on /ai and /first-run, so the observer has to follow the node
  // instead of being attached once to the ref's first value.
  useEffect(() => {
    if (!composerNode) return;
    const measure = () => {
      const next = Math.min(
        Math.ceil(composerNode.offsetHeight) + 2,
        Math.floor(window.innerHeight * 0.72),
      );
      setExpandedHeight(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(composerNode);
    window.addEventListener("resize", measure);
    const frame = requestAnimationFrame(measure);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
    // Content changes (chips hiding, thread opening) can shrink the card; re-measure
    // so the island never keeps the taller stale height as blank space above it.
  }, [composerNode, conversationStarted, showThread, pathname, error]);

  useEffect(() => {
    if (!open) {
      setSettled(false);
      return;
    }
    const focusTimer = setTimeout(() => textareaRef.current?.focus(), 260);
    const settleTimer = setTimeout(() => setSettled(true), 450);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAi();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(focusTimer);
      clearTimeout(settleTimer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, closeAi]);

  useEffect(() => {
    return () => {
      listenRef.current?.cancel();
      speakRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  // The AI Coach page owns session switching; keep this composer on the same chat.
  useEffect(() => {
    return onAiSessionChange((id) => {
      setSessionId(id);
      setInput("");
      setError("");
      setShowThread(false);
    });
  }, []);

  // On the AI Coach page the floating composer is the only composer: open it
  // there, and collapse it again when the page is left.
  useEffect(() => {
    if (pathname === "/ai") {
      if (autoOpenedAiPage.current) return;
      autoOpenedAiPage.current = true;
      openAi();
      return;
    }
    if (autoOpenedAiPage.current) {
      autoOpenedAiPage.current = false;
      closeAi();
    }
  }, [pathname, openAi, closeAi]);

  const sendMessage = async (textOverride?: string, ctxOverride?: string) => {
    const promptText = (textOverride ?? input).trim();
    if (!promptText || sending) return;
    if (!activeProvider) {
      setSetupOpen(true);
      return;
    }
    setShowThread(true);
    setSending(true);
    setError("");
    setPendingPrompt(promptText);
    setStreamText("");
    setInterim("");
    if (!textOverride) setInput("");

    const controller = new AbortController();
    abortRef.current = controller;
    const history = sessionMsgs.slice(-10).map((m) => ({
      role: String(m.role) === "user" ? ("user" as const) : ("assistant" as const),
      content: String(m.content ?? ""),
    }));

    try {
      const result = await streamPlannerChat({
        prompt: promptText,
        sessionId,
        provider: activeProvider,
        history,
        extraContext: ctxOverride,
        signal: controller.signal,
        onDelta: (d) => setStreamText((p) => p + d),
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["ai_messages"] }),
        qc.invalidateQueries({ queryKey: ["ai_usage"] }),
      ]);
      if (
        voice &&
        (voice.autoSpeakReplies || localStorage.getItem("my-planner-voice-mode") === "1")
      ) {
        speakRef.current?.stop();
        speakRef.current = speakText(result.reply, voice, providers);
      }
    } catch (e) {
      const msg = String(e).replace(/^Error:\s*/, "");
      if (msg !== "Generation stopped.") setError(msg);
    } finally {
      abortRef.current = null;
      setSending(false);
      setPendingPrompt(null);
      setStreamText("");
    }
  };

  useEffect(() => {
    if (!request) return;
    if (request.prompt) {
      if (request.autoSend && connected) void sendMessage(request.prompt, request.extraContext);
      else setInput(request.prompt);
    }
    clearRequest();
  }, [request, connected, clearRequest]);

  const toggleVoice = async (expandFirst = false) => {
    if (expandFirst && !open) openAi();
    if (!voice) return;
    if (listening) {
      setListening(false);
      try {
        const text = await listenRef.current?.stop();
        listenRef.current = null;
        if (text?.trim()) {
          setInput(text.trim());
          if (voice.autoSendVoice && connected) void sendMessage(text.trim());
        }
      } catch (e) {
        setError(String((e as Error)?.message ?? e));
      }
      return;
    }
    setInterim("");
    listenRef.current = startListening(voice, providers, {
      onStart: () => setListening(true),
      onInterim: setInterim,
      onAutoEnd: (text) => {
        listenRef.current = null;
        setListening(false);
        setInterim("");
        if (text.trim()) {
          setInput(text.trim());
          if (voice.autoSendVoice && connected) void sendMessage(text.trim());
        }
      },
      onError: (msg) => {
        listenRef.current = null;
        setListening(false);
        setInterim("");
        setError(msg);
      },
    });
  };

  const visibleStream = useMemo(() => {
    if (!streamText) return "";
    const fenceIdx = streamText.indexOf("```planner-actions");
    const raw = fenceIdx !== -1 ? streamText.slice(0, fenceIdx) : streamText;
    return parseStructuredOutput(raw).reply;
  }, [streamText]);

  const parsedLast = useMemo(() => {
    if (!lastAssistant) return null;
    const cleaned = parseStructuredOutput(String(lastAssistant.content ?? ""));
    let actions: AiSuggestedAction[] = cleaned.actions;
    if (lastAssistant.actions_json) {
      try {
        const p = JSON.parse(String(lastAssistant.actions_json));
        if (Array.isArray(p) && p.length > 0) actions = p;
      } catch {
        /* ignore */
      }
    }
    return { id: lastAssistant.id, reply: cleaned.reply, actions };
  }, [lastAssistant]);

  const runAction = async (msgId: number | string, idx: number, action: AiSuggestedAction) => {
    const key = `${msgId}-${idx}`;
    if (appliedKeys[key]) return;
    await applyAction.mutateAsync(action);
    setAppliedKeys((prev) => ({ ...prev, [key]: true }));
  };

  const cycleProvider = () => {
    if (!config || enabledProviders.length < 2) {
      setSetupOpen(true);
      return;
    }
    const idx = enabledProviders.findIndex((p) => p.id === activeProvider?.id);
    const next = enabledProviders[(idx + 1) % enabledProviders.length];
    saveConfig.mutate({ ...config, activeProviderId: next.id });
  };

  if (pathname === "/first-run") return null;

  const screenLabel = SCREEN_LABEL[pathname] ?? "Today";

  return (
    <>
      <div
        className={`ai-island${open ? " is-expanded" : ""}${open && settled ? " is-settled" : ""}`}
        style={{ ["--ai-expanded-h" as string]: `${expandedHeight}px` }}
        role="region"
        aria-label="TNM AI"
      >
        <div className="ai-island-pill" aria-hidden={open || undefined} inert={open}>
          <button
            type="button"
            className="ai-island-trigger"
            onClick={() => openAi()}
          >
            <Icon name="sparkles" size={14} weight="fill" className="ai-island-sparkle" />
            <span className="ai-island-label">Ask TNM AI</span>
          </button>
          <button
            type="button"
            className={`ai-island-mic${listening ? " is-listening" : ""}`}
            aria-label="Voice input"
            title="Speak to TNM AI"
            onClick={() => void toggleVoice(true)}
          >
            <Icon name={listening ? "micOff" : "mic"} size={13} />
          </button>
        </div>

        <div
          ref={setComposerNode}
          className="ai-composer-card"
          aria-hidden={!open || undefined}
          inert={!open}
        >
            <div className="ai-comp-head">
              <div className="ai-comp-head-left">
                <Icon name="sparkles" size={14} weight="fill" className="ai-island-sparkle" />
                <span className="ai-comp-title">TNM AI</span>
                <button
                  type="button"
                  className="ai-comp-model"
                  onClick={cycleProvider}
                  title={connected ? "Click to switch provider or add one" : "Connect an AI provider"}
                >
                  <span className={`ai-comp-dot${connected ? " is-live" : ""}`} />
                  <span className="num">{activeProvider ? activeProvider.model : "Connect provider"}</span>
                  <Icon name="caretDown" size={10} />
                </button>
              </div>
              <div className="ai-comp-head-right">
                <span className="ai-comp-ctx num">
                  {screenLabel} · {todayOpenCount} {todayOpenCount === 1 ? "task" : "tasks"}
                </span>
                {pathname !== "/ai" && (
                  <button
                    type="button"
                    className="ai-comp-icon-btn"
                    aria-label="Open full AI Coach"
                    title="Open full AI Coach"
                    onClick={() => {
                      closeAi();
                      navigate({ to: "/ai" });
                    }}
                  >
                    <Icon name="external" size={11} />
                  </button>
                )}
                <button
                  type="button"
                  className="ai-comp-icon-btn"
                  aria-label="Collapse AI composer"
                  title="Collapse (Esc)"
                  onClick={closeAi}
                >
                  <Icon name="x" size={11} />
                </button>
              </div>
            </div>

            {showThread &&
              pathname !== "/ai" &&
              (pendingPrompt || visibleStream || parsedLast || error) && (
              <ScrollArea className="ai-comp-thread">
                <div className="ai-comp-thread-inner">
                  {pendingPrompt && <div className="ai-comp-user">{pendingPrompt}</div>}
                  {sending && (
                    <div className="ai-comp-reply">
                      {visibleStream ? <MarkdownRich text={visibleStream} /> : "Thinking…"}
                    </div>
                  )}
                  {!sending && parsedLast && (
                    <>
                      <div className="ai-comp-reply">
                        <MarkdownRich text={parsedLast.reply} />
                      </div>
                      {parsedLast.actions.length > 0 && (
                        <div className="ai-comp-actions">
                          {parsedLast.actions.map((act, idx) => {
                            const done = Boolean(appliedKeys[`${parsedLast.id}-${idx}`]);
                            return (
                              <div key={idx} className="ai-comp-action-row">
                                <span className="ai-comp-action-title">
                                  {act.label || act.title || act.category}
                                </span>
                                <button
                                  type="button"
                                  className={`ai-comp-apply${done ? " is-done" : ""}`}
                                  disabled={done || applyAction.isPending}
                                  onClick={() => void runAction(Number(parsedLast.id), idx, act)}
                                >
                                  {done ? "Applied" : "Apply"}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                  {error && <div className="ai-comp-error">{error}</div>}
                </div>
              </ScrollArea>
            )}

            {pathname === "/ai" && error && (
              <div className="ai-comp-error" style={{ padding: "10px 16px 0" }}>
                {error}
              </div>
            )}

            {!conversationStarted && (
              <div className="ai-comp-chips">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    className="ai-comp-chip"
                    disabled={sending}
                    onClick={() => (connected ? void sendMessage(s.prompt) : setInput(s.prompt))}
                  >
                    <Icon name={s.icon} size={12} />
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
            >
              <div className="ai-comp-input-wrap">
                {(listening || interim) && (
                  <div className="ai-comp-interim">
                    <span className="recording-dot" />
                    <span>{interim || "Listening…"}</span>
                  </div>
                )}
                <textarea
                  ref={textareaRef}
                  rows={2}
                  className="ai-comp-textarea"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder={
                    connected
                      ? "Ask TNM AI to prioritize today, reschedule overdue tasks, or log a new habit…"
                      : "Connect an AI provider to start chatting…"
                  }
                  disabled={sending}
                />
              </div>

              <div className="ai-comp-foot">
                <div className="ai-comp-foot-left">
                  <button
                    type="button"
                    className={`ai-comp-voice-btn${listening ? " is-listening" : ""}`}
                    onClick={() => void toggleVoice(false)}
                  >
                    <Icon name={listening ? "micOff" : "mic"} size={12} />
                    <span>{listening ? "Stop" : "Voice"}</span>
                  </button>
                  <button
                    type="button"
                    className="ai-comp-round-btn"
                    aria-label="AI & Voice settings"
                    title="AI & Voice settings"
                    onClick={() => {
                      closeAi();
                      navigate({ to: "/settings", search: { section: "ai-providers" } });
                    }}
                  >
                    <Icon name="sliders" size={12} />
                  </button>
                </div>

                <div className="ai-comp-foot-right">
                  <span className="ai-comp-hint num">Esc to collapse</span>
                  {sending ? (
                    <button
                      type="button"
                      className="ai-comp-send is-stop"
                      aria-label="Stop"
                      onClick={() => abortRef.current?.abort()}
                    >
                      <Icon name="square" size={11} weight="fill" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="ai-comp-send"
                      aria-label="Send"
                      disabled={!input.trim() && connected}
                    >
                      <Icon name="arrowUp" size={13} weight="bold" />
                    </button>
                  )}
                </div>
              </div>
            </form>
        </div>
      </div>

      <AddProviderModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        onConnected={() => void qc.invalidateQueries({ queryKey: ["ai_config"] })}
      />
    </>
  );
}
