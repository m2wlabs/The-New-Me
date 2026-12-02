import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "../lib/api";
import type { AiProviderConfig, AiSuggestedAction, AiVoiceConfig } from "../lib/api";
import { newAiSessionId, readAiSession, writeAiSession } from "../lib/aiSession";
import { parseStructuredOutput } from "../lib/aiParser";
import { isProviderReady, streamPlannerChat } from "../lib/aiEngine";
import {
  listBrowserVoices,
  onBrowserVoicesChanged,
  resolveVoiceTarget,
  speakText,
  startListening,
  type ListenHandle,
  type SpeakHandle,
} from "../lib/voiceEngine";
import {
  useAiConfig,
  useAiMessages,
  useAiUsage,
  useApplyAiAction,
  useGoals,
  useRoutines,
  useSaveAiConfig,
  useTasks,
} from "../lib/hooks";
import {
  AddProviderModal,
  buildVoiceProviderOptions,
  fmtLatency,
  fmtTokens,
  selectedVoiceOptionValue,
  voicePatchForSelection,
} from "../components/AiWidgets";
import ScrollArea from "../components/ScrollArea";
import {
  Alert,
  Button,
  ComboboxField,
  Icon,
  Input,
  PageShell,
  Popover,
  Progress,
  RailHeader,
  SelectField,
  Switch,
  useToast,
} from "../components/ui";

const STARTERS = [
  {
    title: "Plan my day",
    subtitle: "Prioritize today's tasks and reschedule overdue work.",
    prompt:
      "Look at my overdue tasks, today's plan, and active goals. Recommend my top 3 priorities today and propose concrete task reschedules or additions.",
    icon: "calendar",
  },
  {
    title: "Audit this week",
    subtitle: "Review tracked hours, completion rate, and spending.",
    prompt:
      "Analyze my tasks, tracked time, and spending this month. What's working, what's drifting, and what 3 changes should I make this week?",
    icon: "chart",
  },
  {
    title: "Break down a goal",
    subtitle: "Turn active goals into scheduled tasks for the next 5 days.",
    prompt:
      "Review my active goals and suggest concrete, bite-sized tasks for the next 5 days to make steady progress on them.",
    icon: "target",
  },
  {
    title: "Check my non-negotiables",
    subtitle: "Audit daily routines and streak consistency.",
    prompt:
      "Review my daily non-negotiables and their recent check-ins. Which habits are slipping, and what is the smallest change that would protect my streak?",
    icon: "repeat",
  },
];

function greetingByTime() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

type ChatSession = { id: string; title: string; lastAt: string; count: number };

function sessionWhen(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function ActionBadge({ type }: { type: AiSuggestedAction["type"] }) {
  switch (type) {
    case "create_task":
      return <span className="chip chip-blue">New task</span>;
    case "complete_task":
      return <span className="chip chip-green">Complete</span>;
    case "reschedule_task":
      return <span className="chip chip-orange">Reschedule</span>;
    case "create_goal":
      return <span className="chip chip-purple">New goal</span>;
    case "create_money_entry":
      return <span className="chip chip-green">Money</span>;
    case "create_theme":
      return <span className="chip chip-neutral">Theme</span>;
    case "create_routine":
      return <span className="chip chip-purple">Non-negotiable</span>;
    default:
      return <span className="chip chip-neutral">Action</span>;
  }
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };
  return (
    <div className="ai-code-block">
      <div className="ai-code-head">
        <span>{lang || "code"}</span>
        <button type="button" className="ai-code-copy" onClick={copy}>
          <Icon name={copied ? "check" : "copy"} size={12} />
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <ScrollArea className="ai-code-scroll" horizontal>
        <pre>
          <code>{code}</code>
        </pre>
      </ScrollArea>
    </div>
  );
}

function MarkdownRich({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let ulItems: string[] = [];
  let olItems: string[] = [];
  let quoteLines: string[] = [];
  let inCode = false;
  let codeLang = "";
  let codeLines: string[] = [];

  const renderInline = (line: string): React.ReactNode[] => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
    return parts.map((p, idx) => {
      if (p.startsWith("**") && p.endsWith("**") && p.length > 4) {
        return <strong key={idx}>{p.slice(2, -2)}</strong>;
      }
      if (p.startsWith("`") && p.endsWith("`") && p.length > 2) {
        return (
          <code key={idx} className="ai-inline-code">
            {p.slice(1, -1)}
          </code>
        );
      }
      if (p.startsWith("*") && p.endsWith("*") && p.length > 2) {
        return <em key={idx}>{p.slice(1, -1)}</em>;
      }
      return p;
    });
  };

  const flushLists = (key: string) => {
    if (ulItems.length) {
      blocks.push(
        <ul key={`ul-${key}`} className="ai-list">
          {ulItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      ulItems = [];
    }
    if (olItems.length) {
      blocks.push(
        <ol key={`ol-${key}`} className="ai-list">
          {olItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      olItems = [];
    }
    if (quoteLines.length) {
      blocks.push(
        <blockquote
          key={`q-${key}`}
          style={{
            margin: "6px 0",
            paddingLeft: 12,
            borderLeft: "2px solid var(--border-strong)",
            color: "var(--text-secondary)",
          }}
        >
          {quoteLines.map((q, i) => (
            <p key={i} className="ai-p">
              {renderInline(q)}
            </p>
          ))}
        </blockquote>,
      );
      quoteLines = [];
    }
  };

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (trimmed.startsWith("```")) {
      if (!inCode) {
        flushLists(`cs-${idx}`);
        inCode = true;
        codeLang = trimmed.slice(3).trim();
        codeLines = [];
      } else {
        blocks.push(<CodeBlock key={`code-${idx}`} lang={codeLang} code={codeLines.join("\n")} />);
        inCode = false;
        codeLang = "";
        codeLines = [];
      }
      return;
    }
    if (inCode) {
      codeLines.push(raw);
      return;
    }
    if (!trimmed) {
      flushLists(`sp-${idx}`);
      return;
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushLists(`hr-${idx}`);
      blocks.push(<hr key={`hr-${idx}`} style={{ border: 0, borderTop: "1px solid var(--border-hairline)", margin: "8px 0" }} />);
      return;
    }
    if (trimmed.startsWith("> ")) {
      if (ulItems.length || olItems.length) flushLists(`qp-${idx}`);
      quoteLines.push(trimmed.slice(2));
      return;
    }
    if (/^[-*•]\s+/.test(trimmed)) {
      if (olItems.length || quoteLines.length) flushLists(`up-${idx}`);
      ulItems.push(trimmed.replace(/^[-*•]\s+/, ""));
      return;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      if (ulItems.length || quoteLines.length) flushLists(`op-${idx}`);
      olItems.push(trimmed.replace(/^\d+\.\s+/, ""));
      return;
    }
    flushLists(`p-${idx}`);
    if (trimmed.startsWith("### ")) {
      blocks.push(<h4 key={idx} className="ai-h">{renderInline(trimmed.slice(4))}</h4>);
    } else if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
      blocks.push(<h3 key={idx} className="ai-h">{renderInline(trimmed.replace(/^#+\s+/, ""))}</h3>);
    } else {
      blocks.push(<p key={idx} className="ai-p">{renderInline(trimmed)}</p>);
    }
  });

  if (inCode && codeLines.length) {
    blocks.push(<CodeBlock key="code-tail" lang={codeLang} code={codeLines.join("\n")} />);
  }
  flushLists("end");

  return <div>{blocks}</div>;
}

function VoiceQuickSwitch({
  voice,
  providers,
  activeProviderId,
  onSave,
}: {
  voice: AiVoiceConfig;
  providers: AiProviderConfig[];
  activeProviderId?: string;
  onSave: (patch: Partial<AiVoiceConfig>) => void;
}) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listBrowserVoices());
  const [ttsVoiceDraft, setTtsVoiceDraft] = useState(voice.ttsVoice);

  useEffect(() => {
    setVoices(listBrowserVoices());
    return onBrowserVoicesChanged(setVoices);
  }, []);

  useEffect(() => setTtsVoiceDraft(voice.ttsVoice), [voice.ttsVoice]);

  const providerOptions = useMemo(() => buildVoiceProviderOptions(providers), [providers]);
  const ttsTarget = useMemo(
    () => resolveVoiceTarget(voice, providers, "tts", activeProviderId),
    [voice, providers, activeProviderId],
  );
  const ttsSelection = selectedVoiceOptionValue(voice, providers, "tts", activeProviderId);
  const sttSelection = selectedVoiceOptionValue(voice, providers, "stt", activeProviderId);

  const ttsVoiceOptions =
    ttsTarget.adapter === "browser"
      ? [{ value: "", label: "System default" }, ...voices.map((v) => ({ value: v.name, label: v.name }))]
      : ttsTarget.adapter === "google"
        ? ["Kore", "Puck", "Charon", "Fenrir", "Aoede"].map((v) => ({ value: v, label: v }))
        : ttsTarget.adapter === "xai"
          ? ["eve", "ara", "rex", "sal", "leo"].map((v) => ({ value: v, label: v }))
          : ttsTarget.providerKind === "openai" && !voice.ttsBaseUrl.trim()
            ? ["alloy", "ash", "coral", "echo", "nova", "onyx", "sage", "shimmer"].map((v) => ({
                value: v,
                label: v,
              }))
            : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label className="field">
        <span className="field-label">Speak with</span>
        <SelectField
          value={ttsSelection}
          onChange={(selection) => onSave(voicePatchForSelection(selection, providers, "tts"))}
          ariaLabel="TTS provider"
          options={providerOptions}
        />
      </label>
      <label className="field">
        <span className="field-label">Voice</span>
        {ttsVoiceOptions ? (
          <SelectField
            value={voice.ttsVoice}
            onChange={(ttsVoice) => onSave({ ttsVoice })}
            ariaLabel="TTS voice"
            options={ttsVoiceOptions}
          />
        ) : (
          <Input
            value={ttsVoiceDraft}
            placeholder="alloy"
            onChange={(e) => setTtsVoiceDraft(e.target.value)}
            onBlur={() => {
              if (ttsVoiceDraft !== voice.ttsVoice) onSave({ ttsVoice: ttsVoiceDraft.trim() });
            }}
          />
        )}
      </label>
      <label className="field">
        <span className="field-label">Listen with</span>
        <SelectField
          value={sttSelection}
          onChange={(selection) => onSave(voicePatchForSelection(selection, providers, "stt"))}
          ariaLabel="STT provider"
          options={providerOptions}
        />
      </label>
    </div>
  );
}

export function AiPage() {
  const { data: config } = useAiConfig();
  const saveConfig = useSaveAiConfig();
  const { data: messages = [] } = useAiMessages();
  const { data: usage } = useAiUsage();
  const { data: tasks = [] } = useTasks();
  const { data: goals = [] } = useGoals();
  const { data: routines = [] } = useRoutines();
  const applyAction = useApplyAiAction();
  const qc = useQueryClient();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingUserPrompt, setPendingUserPrompt] = useState<string | null>(null);
  const [streamText, setStreamText] = useState("");
  const [error, setError] = useState("");
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [voicePopoverOpen, setVoicePopoverOpen] = useState(false);
  const [appliedKeys, setAppliedKeys] = useState<Record<string, boolean>>({});
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [voiceMode, setVoiceMode] = useState(() => localStorage.getItem("my-planner-voice-mode") === "1");
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [interim, setInterim] = useState("");
  const [sessionId, setSessionId] = useState<string>(() => readAiSession());

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listenRef = useRef<ListenHandle | null>(null);
  const speakRef = useRef<SpeakHandle | null>(null);

  const providers = config?.providers ?? [];
  const enabledProviders = providers.filter((p) => isProviderReady(p));
  const activeProvider =
    enabledProviders.find((p) => p.id === config?.activeProviderId) ?? enabledProviders[0];
  const connected = Boolean(activeProvider);
  const voice = config?.voice;

  useEffect(() => {
    localStorage.setItem("my-planner-voice-mode", voiceMode ? "1" : "0");
  }, [voiceMode]);

  useEffect(() => {
    return () => {
      listenRef.current?.cancel();
      speakRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  const sessionMsgs = useMemo(
    () => messages.filter((m) => String(m.session_id || "default") === sessionId),
    [messages, sessionId],
  );

  const sessions = useMemo(() => {
    const byId = new Map<string, ChatSession>();
    for (const m of messages) {
      const id = String(m.session_id || "default");
      const at = String(m.created_at ?? "");
      let entry = byId.get(id);
      if (!entry) {
        entry = { id, title: "New chat", lastAt: at, count: 0 };
        byId.set(id, entry);
      }
      entry.count += 1;
      if (at > entry.lastAt) entry.lastAt = at;
      if (entry.title === "New chat" && String(m.role) === "user") {
        const text = String(m.content ?? "").replace(/\s+/g, " ").trim();
        if (text) entry.title = text.length > 46 ? `${text.slice(0, 46)}…` : text;
      }
    }
    return [...byId.values()].sort((a, b) =>
      a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0,
    );
  }, [messages]);

  const today = api.todayLocal();
  const todayOpen = tasks.filter((t) => t.status !== "done" && String(t.planned_date) === today).length;
  const overdueCount = tasks.filter((t) => t.status !== "done" && String(t.planned_date) < today).length;
  const activeGoals = goals.filter((g) => g.status !== "done").length;
  const activeRoutines = routines.filter((r) => Number(r.active) === 1).length;

  const stopSpeaking = () => {
    speakRef.current?.stop();
    speakRef.current = null;
    setSpeakingKey(null);
  };

  const speak = (key: string, text: string) => {
    if (!voice) return;
    if (speakingKey === key) {
      stopSpeaking();
      return;
    }
    speakRef.current?.stop();
    setSpeakingKey(key);
    speakRef.current = speakText(text, voice, providers, {
      onEnd: () => setSpeakingKey((cur) => (cur === key ? null : cur)),
      onError: (message) => {
        setSpeakingKey(null);
        toast({ type: "error", title: "Could not speak reply", description: message });
      },
    });
  };

  const sendMessage = async (textOverride?: string) => {
    const promptText = (textOverride ?? input).trim();
    if (!promptText || sending) return;
    if (!activeProvider) {
      setSetupOpen(true);
      return;
    }
    stopSpeaking();
    setSending(true);
    setError("");
    setLastFailedPrompt(null);
    setPendingUserPrompt(promptText);
    setStreamText("");
    setInterim("");
    if (!textOverride) setInput("");

    const controller = new AbortController();
    abortRef.current = controller;
    const history = sessionMsgs.slice(-12).map((m) => ({
      role: String(m.role) === "user" ? ("user" as const) : ("assistant" as const),
      content: String(m.content ?? ""),
    }));

    try {
      const result = await streamPlannerChat({
        prompt: promptText,
        sessionId,
        provider: activeProvider,
        history,
        signal: controller.signal,
        onDelta: (text) => setStreamText((prev) => prev + text),
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["ai_messages"] }),
        qc.invalidateQueries({ queryKey: ["ai_usage"] }),
      ]);
      if (voice && (voice.autoSpeakReplies || voiceMode)) {
        speak(`live-${Date.now()}`, result.reply);
      }
    } catch (e) {
      await qc.invalidateQueries({ queryKey: ["ai_usage"] });
      const msg = String(e).replace(/^Error:\s*/, "");
      if (msg !== "Generation stopped.") {
        setError(msg);
        setLastFailedPrompt(promptText);
      }
    } finally {
      abortRef.current = null;
      setSending(false);
      setPendingUserPrompt(null);
      setStreamText("");
    }
  };

  const patchVoice = (patch: Partial<AiVoiceConfig>) => {
    if (!config) return;
    saveConfig.mutate({ ...config, voice: { ...config.voice, ...patch } });
  };

  const setProvider = (id: string) => {
    if (!config) return;
    saveConfig.mutate({ ...config, activeProviderId: id });
  };

  const setModel = (model: string) => {
    if (!config || !activeProvider) return;
    saveConfig.mutate({
      ...config,
      providers: config.providers.map((p) => (p.id === activeProvider.id ? { ...p, model } : p)),
    });
  };

  const startVoiceInput = async () => {
    if (!voice) return;
    if (listening) {
      setListening(false);
      setTranscribing(true);
      try {
        const text = await listenRef.current?.stop();
        listenRef.current = null;
        setTranscribing(false);
        if (text?.trim()) {
          setInput(text.trim());
          if (voice.autoSendVoice) void sendMessage(text.trim());
        }
      } catch (e) {
        setTranscribing(false);
        setError(String((e as Error)?.message ?? e));
      }
      return;
    }
    stopSpeaking();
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
          if (voice.autoSendVoice) void sendMessage(text.trim());
        }
      },
      onError: (message) => {
        listenRef.current = null;
        setListening(false);
        setInterim("");
        setError(message);
      },
    });
  };

  const resetChatView = () => {
    stopSpeaking();
    setAppliedKeys({});
    setError("");
    setLastFailedPrompt(null);
    setPendingUserPrompt(null);
    setStreamText("");
    setInterim("");
    setCopiedMsgId(null);
  };

  const startNewChat = () => {
    if (!sending && sessionMsgs.length === 0) {
      textareaRef.current?.focus();
      return;
    }
    if (sending) abortRef.current?.abort();
    const id = newAiSessionId();
    writeAiSession(id);
    setSessionId(id);
    resetChatView();
    textareaRef.current?.focus();
    toast({ type: "success", title: "Started a new conversation" });
  };

  const openSession = (id: string) => {
    if (id === sessionId) return;
    if (sending) abortRef.current?.abort();
    writeAiSession(id);
    setSessionId(id);
    resetChatView();
  };

  const deleteSession = async (id: string) => {
    const deletingActive = id === sessionId;
    if (deletingActive && sending) abortRef.current?.abort();
    await api.clearAiMessages(id);
    await qc.invalidateQueries({ queryKey: ["ai_messages"] });
    if (deletingActive) {
      const next = sessions.find((s) => s.id !== id);
      const nextId = next?.id ?? newAiSessionId();
      writeAiSession(nextId);
      setSessionId(nextId);
      resetChatView();
    }
    toast({ type: "success", title: "Chat deleted" });
  };

  const copyReply = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(key);
      setTimeout(() => setCopiedMsgId((cur) => (cur === key ? null : cur)), 1600);
    } catch {
      /* ignore */
    }
  };

  const runAction = async (msgId: number | string, idx: number, action: AiSuggestedAction) => {
    const key = `${msgId}-${idx}`;
    if (appliedKeys[key]) return;
    await applyAction.mutateAsync(action);
    setAppliedKeys((prev) => ({ ...prev, [key]: true }));
  };

  const runAllActions = async (msgId: number | string, actions: AiSuggestedAction[]) => {
    for (let i = 0; i < actions.length; i++) {
      const key = `${msgId}-${i}`;
      if (!appliedKeys[key]) {
        await applyAction.mutateAsync(actions[i]);
        setAppliedKeys((prev) => ({ ...prev, [key]: true }));
      }
    }
  };

  const visibleStreamText = useMemo(() => {
    if (!streamText) return "";
    const fenceIdx = streamText.indexOf("```planner-actions");
    const rawVisible = fenceIdx !== -1 ? streamText.slice(0, fenceIdx) : streamText;
    return parseStructuredOutput(rawVisible).reply;
  }, [streamText]);

  const budgetTotal = usage?.monthly_token_budget ?? 1_000_000;
  const monthTok = usage?.month.total_tokens ?? 0;
  const budgetPct = budgetTotal ? Math.min(100, Math.round((monthTok / budgetTotal) * 100)) : 0;

  const rail = (
    <>
      <RailHeader title="COACH CONTEXT" />

      <div className="rail-section">
        <div className="rail-section-head">
          <span className="eyebrow">CHAT HISTORY</span>
          <button type="button" className="rail-link is-accent" onClick={startNewChat}>
            <Icon name="plus" size={11} /> New
          </button>
        </div>
        {sessions.length === 0 ? (
          <span className="field-hint">Your saved chats will appear here.</span>
        ) : (
          <div className="ai-history-list">
            {sessions.map((s) => (
              <div key={s.id} className={`ai-history-item${s.id === sessionId ? " is-active" : ""}`}>
                <button
                  type="button"
                  className="ai-history-main"
                  onClick={() => openSession(s.id)}
                  title={s.title}
                >
                  <span className="ai-history-title">{s.title}</span>
                  <span className="ai-history-meta">
                    {s.count} {s.count === 1 ? "message" : "messages"}
                    {sessionWhen(s.lastAt) ? ` · ${sessionWhen(s.lastAt)}` : ""}
                  </span>
                </button>
                <button
                  type="button"
                  className="ai-history-del"
                  aria-label={`Delete chat: ${s.title}`}
                  title="Delete chat"
                  onClick={() => void deleteSession(s.id)}
                >
                  <Icon name="trash" size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rail-section">
        <div className="field-hint">Injected live from local SQLite:</div>
        {[
          `Today · ${todayOpen} open, ${overdueCount} overdue`,
          `Routines · ${activeRoutines} active non-negotiables`,
          `Goals · ${activeGoals} active horizons`,
          "Money · Monthly cashflow summary",
        ].map((item) => (
          <div key={item} style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 0" }}>
            <span
              style={{
                width: 15,
                height: 15,
                borderRadius: 999,
                background: "var(--success)",
                color: "#fff",
                display: "inline-grid",
                placeItems: "center",
                flex: "0 0 auto",
              }}
            >
              <Icon name="check" size={9} weight="bold" />
            </span>
            <span style={{ fontSize: 12.5 }}>{item}</span>
          </div>
        ))}
      </div>

      {voice && (
        <div className="rail-section">
          <span className="eyebrow">VOICE MODE</span>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 12.5 }}>Auto-speak replies</span>
            <Switch
              checked={voice.autoSpeakReplies}
              onChange={(autoSpeakReplies) => patchVoice({ autoSpeakReplies })}
              label="Auto-speak replies"
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 12.5 }}>Auto-send voice input</span>
            <Switch
              checked={voice.autoSendVoice}
              onChange={(autoSendVoice) => patchVoice({ autoSendVoice })}
              label="Auto-send voice input"
            />
          </div>
          <div className="field-hint num" style={{ fontSize: 11 }}>
            TTS: {voice.ttsProvider} · STT: {voice.sttProvider}
          </div>
        </div>
      )}

      <div className="rail-section">
        <div className="rail-section-head">
          <span className="eyebrow">MONTHLY BUDGET</span>
          <span className="rail-fig num">{budgetPct}%</span>
        </div>
        <Progress value={budgetPct} />
        <div className="field-hint num" style={{ fontSize: 11 }}>
          {fmtTokens(monthTok)} / {fmtTokens(budgetTotal)} tokens · Today {fmtTokens(usage?.today.total_tokens ?? 0)}
        </div>
      </div>

      <div className="rail-footer">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
          <span style={{ color: "var(--text-muted)" }}>Providers &amp; voice</span>
          <button
            type="button"
            className="rail-link is-accent"
            onClick={() => navigate({ to: "/settings", search: { section: "ai-providers" } })}
          >
            Settings <Icon name="arrowRight" size={11} />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <PageShell rail={rail} fullHeight>
      <div className="ai-page-shell">
        <header className="ai-coach-head">
          <div className="ai-coach-head-left">
            <h1 className="page-title" style={{ fontSize: 24 }}>
              AI Coach
            </h1>
            {connected && activeProvider ? (
              <div className="ai-model-pill">
                <span className="ai-comp-dot is-live" />
                <span className="num">
                  {activeProvider.name} · {activeProvider.model}
                </span>
              </div>
            ) : (
              <Button size="sm" variant="primary" onClick={() => setSetupOpen(true)}>
                <Icon name="key" size={13} /> Connect AI provider
              </Button>
            )}
          </div>

          <div className="ai-coach-head-right">
            <Popover
              open={voicePopoverOpen}
              onOpenChange={setVoicePopoverOpen}
              side="bottom"
              align="end"
              showClose
              title="Voice model"
              description="Switch speech in and out"
              trigger={
                <Button
                  size="sm"
                  variant={voiceMode ? "primary" : "secondary"}
                  onClick={() => setVoiceMode((v) => !v)}
                >
                  <Icon name={voiceMode ? "volume" : "volumeOff"} size={13} />
                  {voiceMode ? "Voice on" : "Voice"}
                </Button>
              }
            >
              {voice && (
                <VoiceQuickSwitch
                  voice={voice}
                  providers={providers}
                  activeProviderId={config?.activeProviderId}
                  onSave={patchVoice}
                />
              )}
            </Popover>

            {sessionMsgs.length > 0 && (
              <Button size="sm" variant="secondary" onClick={startNewChat}>
                <Icon name="plus" size={13} /> New chat
              </Button>
            )}
          </div>
        </header>

        <ScrollArea className="ai-thread-scroll">
        {sessionMsgs.length === 0 && !pendingUserPrompt ? (
          <div className="ai-empty-hero">
            <h2>{greetingByTime()}. What should we focus on?</h2>
            <p>
              Ask {activeProvider ? activeProvider.name : "TNM AI"} about today's schedule, goals,
              tracked time, spending, or habits. Changes are proposed as one-click cards.
            </p>
            <div className="ai-starter-grid">
              {STARTERS.map((s) => (
                <button
                  key={s.title}
                  type="button"
                  className="ai-starter-card"
                  disabled={sending}
                  onClick={() => (connected ? void sendMessage(s.prompt) : setInput(s.prompt))}
                >
                  <div className="ai-starter-head">
                    <span className="ai-starter-ic">
                      <Icon name={s.icon} size={15} />
                    </span>
                    <strong>{s.title}</strong>
                  </div>
                  <span>{s.subtitle}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="ai-thread-list">
            {sessionMsgs.map((m, idx) => {
              const isUser = m.role === "user";
              const rawContent = String(m.content ?? "");
              const cleaned = isUser
                ? { reply: rawContent, actions: [] as AiSuggestedAction[] }
                : parseStructuredOutput(rawContent);
              let actions: AiSuggestedAction[] = cleaned.actions;
              if (!isUser && m.actions_json) {
                try {
                  const parsed = JSON.parse(String(m.actions_json));
                  if (Array.isArray(parsed) && parsed.length > 0) actions = parsed;
                } catch {
                  /* ignore */
                }
              }
              const remainingCount = actions.filter((_, aIdx) => !appliedKeys[`${m.id}-${aIdx}`]).length;
              const isLastAssistant = !isUser && idx === sessionMsgs.length - 1 && !sending;
              const prevUserText =
                isLastAssistant && idx > 0 && sessionMsgs[idx - 1]?.role === "user"
                  ? String(sessionMsgs[idx - 1].content ?? "")
                  : null;

              let usageLabel = "";
              if (!isUser && m.usage_json) {
                try {
                  const u = JSON.parse(String(m.usage_json)) as { total_tokens?: number; latency_ms?: number };
                  const parts: string[] = [];
                  if (u.total_tokens && u.total_tokens > 0) parts.push(`${fmtTokens(u.total_tokens)} tok`);
                  if (u.latency_ms && u.latency_ms > 0) parts.push(fmtLatency(u.latency_ms));
                  usageLabel = parts.join(" · ");
                } catch {
                  /* ignore */
                }
              }

              if (isUser) {
                return (
                  <div key={m.id} className="ai-turn ai-turn--user">
                    <div className="ai-user-bubble">{rawContent}</div>
                  </div>
                );
              }

              return (
                <div key={m.id} className="ai-turn">
                  <div className="ai-assistant-avatar" aria-hidden="true">
                    <Icon name="sparkles" size={14} weight="fill" />
                  </div>
                  <div className="ai-assistant-body">
                    <MarkdownRich text={cleaned.reply} />

                    {actions.length > 0 && (
                      <div className="ai-actions-box">
                        <div className="ai-actions-head">
                          <span className="eyebrow">PROPOSED ACTIONS</span>
                          {remainingCount > 1 && (
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={applyAction.isPending}
                              onClick={() => void runAllActions(Number(m.id), actions)}
                            >
                              Apply all ({remainingCount})
                            </Button>
                          )}
                        </div>
                        {actions.map((act, aIdx) => {
                          const done = Boolean(appliedKeys[`${m.id}-${aIdx}`]);
                          return (
                            <div className="ai-action-row" key={aIdx}>
                              <div className="ai-action-meta">
                                <ActionBadge type={act.type} />
                                <div className="ai-action-copy">
                                  <strong>{act.label || act.title || act.category}</strong>
                                  <span className="num">
                                    {[
                                      act.planned_date || act.date,
                                      act.time_of_day,
                                      act.estimate_mins ? `${act.estimate_mins}m` : null,
                                      act.amount_usd != null
                                        ? `$${Number(act.amount_usd).toFixed(2)} ${act.direction ?? "out"}`
                                        : null,
                                      act.theme_name,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </span>
                                </div>
                              </div>
                              <Button
                                size="sm"
                                variant={done ? "ghost" : "primary"}
                                disabled={done || applyAction.isPending}
                                onClick={() => void runAction(Number(m.id), aIdx, act)}
                              >
                                {done ? (
                                  <>
                                    <Icon name="check" size={12} weight="bold" /> Applied
                                  </>
                                ) : (
                                  "Apply"
                                )}
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="ai-msg-meta-bar">
                      <div className="ai-msg-meta-actions">
                        <button
                          type="button"
                          className="ai-msg-action-btn"
                          onClick={() => speak(String(m.id), cleaned.reply)}
                        >
                          <Icon name={speakingKey === String(m.id) ? "volumeOff" : "volume"} size={12} />
                          <span>{speakingKey === String(m.id) ? "Stop" : "Listen"}</span>
                        </button>
                        <button
                          type="button"
                          className="ai-msg-action-btn"
                          onClick={() => void copyReply(String(m.id), cleaned.reply)}
                        >
                          <Icon name={copiedMsgId === String(m.id) ? "check" : "copy"} size={12} />
                          <span>{copiedMsgId === String(m.id) ? "Copied" : "Copy"}</span>
                        </button>
                        {prevUserText && (
                          <button
                            type="button"
                            className="ai-msg-action-btn"
                            onClick={() => void sendMessage(prevUserText)}
                          >
                            <Icon name="refresh" size={12} />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                      <span className="field-hint num" style={{ fontSize: 11 }}>
                        {[m.model ? String(m.model) : null, usageLabel].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {pendingUserPrompt && (
              <>
                <div className="ai-turn ai-turn--user">
                  <div className="ai-user-bubble">{pendingUserPrompt}</div>
                </div>
                <div className="ai-turn">
                  <div className="ai-assistant-avatar" aria-hidden="true">
                    <Icon name="sparkles" size={14} weight="fill" />
                  </div>
                  <div className="ai-assistant-body">
                    {visibleStreamText ? (
                      <MarkdownRich text={visibleStreamText} />
                    ) : (
                      <span className="field-hint">Thinking with {activeProvider?.model}…</span>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {error && (
          <Alert
            type="error"
            title="Could not get a reply"
            description={error}
            actions={
              lastFailedPrompt ? (
                <Button size="sm" variant="secondary" onClick={() => void sendMessage(lastFailedPrompt)}>
                  <Icon name="refresh" size={12} /> Retry
                </Button>
              ) : undefined
            }
          />
        )}
        </ScrollArea>

        <div className="ai-composer-dock">
          <form
            className="ai-inline-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
          >
            <div className="ai-comp-head">
              <div className="ai-comp-head-left">
                <Icon name="sparkles" size={14} weight="fill" className="ai-island-sparkle" />
                <span className="ai-comp-title">TNM AI</span>
                {enabledProviders.length > 0 && (
                  <SelectField
                    ariaLabel="Provider"
                    className="ai-comp-model"
                    value={activeProvider?.id ?? ""}
                    onChange={setProvider}
                    options={enabledProviders.map((p) => ({
                      value: p.id,
                      label: p.name,
                    }))}
                  />
                )}
              </div>
              {activeProvider && (
                <div style={{ width: 200 }}>
                  <ComboboxField
                    value={activeProvider.model}
                    onChange={setModel}
                    ariaLabel="Model"
                    options={[...new Set([...(activeProvider.discoveredModels ?? []), activeProvider.model])]
                      .filter(Boolean)
                      .map((m) => ({ value: m, label: m }))}
                  />
                </div>
              )}
            </div>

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
                    ? `Ask ${activeProvider?.name} to plan your day, break down a goal, or check your habits…`
                    : "Connect an AI provider above to start coaching…"
                }
                disabled={sending}
              />
            </div>

            <div className="ai-comp-foot">
              <div className="ai-comp-foot-left">
                <button
                  type="button"
                  className={`ai-comp-voice-btn${listening ? " is-listening" : ""}`}
                  onClick={() => void startVoiceInput()}
                  disabled={transcribing}
                >
                  <Icon name={listening ? "micOff" : "mic"} size={12} />
                  <span>{listening ? "Stop" : transcribing ? "Transcribing…" : "Voice"}</span>
                </button>
              </div>
              <div className="ai-comp-foot-right">
                <span className="ai-comp-hint">Shift+Enter for new line</span>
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
                    disabled={!input.trim() || !connected}
                  >
                    <Icon name="arrowUp" size={13} weight="bold" />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>

        <AddProviderModal
          open={setupOpen}
          onClose={() => setSetupOpen(false)}
          onConnected={() => void qc.invalidateQueries({ queryKey: ["ai_config"] })}
        />
      </div>
    </PageShell>
  );
}
