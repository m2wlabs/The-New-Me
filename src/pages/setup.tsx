import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "../lib/api";
import {
  useAiConfig,
  useCurrency,
  useDebouncedSettings,
  useGoalMut,
  useRefreshRates,
  useSettings,
  useThemeMut,
} from "../lib/hooks";
import { currencyOptions } from "../lib/currency";
import { AiProvidersCard, AiUsageCard, VoiceSettingsCard } from "../components/AiWidgets";
import { TnmLogo } from "../components/TnmLogo";
import {
  Alert,
  Button,
  ComboboxField,
  Icon,
  Input,
  PageHead,
  PageShell,
  RailHeader,
  Switch,
  TimeField,
  useToast,
} from "../components/ui";

const SWATCHES = [
  "#D95D39",
  "#C4322B",
  "#E0574F",
  "#C2456F",
  "#A94A7E",
  "#9B4DCA",
  "#6C47B8",
  "#4A5BC4",
  "#7B5EA7",
  "#2F6FB0",
  "#3C8DDB",
  "#2F8FA6",
  "#3E6F73",
  "#2A8C68",
  "#4FA05F",
  "#5A9E3D",
  "#8A9B2F",
  "#6B7F5E",
  "#C67D1E",
  "#D9A03A",
  "#B8742E",
  "#8C6A4A",
  "#8A7466",
  "#5B6B7C",
];

function SettingRow({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="setting-row">
      <div className="setting-copy">
        <strong>{title}</strong>
        {hint && <span>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------ Settings Page */

export function SettingsPage({ initialSection }: { initialSection?: string }) {
  const { data: settings = {} } = useSettings();
  const { data: aiConfig } = useAiConfig();
  const save = useDebouncedSettings();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [section, setSection] = useState(initialSection || "ai-providers");
  const [status, setStatus] = useState("");
  const [backups, setBackups] = useState<api.BackupItem[]>([]);
  const [restoreName, setRestoreName] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [backupKeep, setBackupKeep] = useState("30");
  const { code, rate, table } = useCurrency();

  useEffect(() => {
    if (settings.backup_keep != null) {
      setBackupKeep(String(settings.backup_keep));
    }
  }, [settings.backup_keep]);

  const { refresh: refreshRates, busy: ratesBusy, error: ratesError } = useRefreshRates();
  const currencies = currencyOptions(table.rates);
  const ratesAt = table.at
    ? new Date(table.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : "Never";

  const refresh = () => api.listBackups().then(setBackups).catch(() => setBackups([]));
  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (initialSection) {
      setSection(initialSection);
    }
  }, [initialSection]);

  const pickFolder = async () => {
    const { path } = await api.pickBackupFolder();
    if (path) {
      save({ backup_folder: path });
      setStatus(`Backup folder: ${path}`);
      setTimeout(refresh, 450);
    }
  };

  const exportJson = async () => {
    try {
      const data = await api.exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tnm-export-${api.todayLocal()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ type: "success", title: "Exported workspace data to JSON" });
    } catch (e) {
      toast({ type: "error", title: "Export failed", description: String(e) });
    }
  };

  const sections = [
    { id: "ai-providers", label: "AI Providers" },
    { id: "ai-voice", label: "Voice" },
    { id: "ai-usage", label: "Usage" },
    { id: "general", label: "General" },
    { id: "currency", label: "Currency" },
    { id: "backup", label: "Backups" },
    { id: "review", label: "Weekly Review" },
  ];

  const rail = (
    <>
      <RailHeader title="STORAGE & HEALTH" />

      <div className="rail-section">
        <div
          style={{
            padding: 14,
            borderRadius: 10,
            background: "var(--bg-sidebar)",
            border: "1px solid var(--border-hairline)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <strong className="num" style={{ fontSize: 13 }}>
            my-planner.db
          </strong>
          <span className="field-hint num" style={{ fontSize: 11 }}>
            SQLite WAL · Schema v5 · Local-first
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
          {[
            `${aiConfig?.providers.length ?? 0} AI ${(aiConfig?.providers.length ?? 0) === 1 ? "provider" : "providers"} configured`,
            settings.last_backup_at
              ? `Last backup · ${new Date(settings.last_backup_at).toLocaleDateString()} (${backups.length} saved)`
              : "No backup taken yet",
            table.at ? `Exchange rates synced · ${new Date(table.at).toLocaleDateString()}` : "Rates cached locally",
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
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{item}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rail-section">
        <span className="eyebrow">PORTABILITY</span>
        <Button size="sm" variant="secondary" className="btn-block" onClick={exportJson}>
          <Icon name="download" size={13} /> Export JSON
        </Button>
        <Button size="sm" variant="ghost" className="btn-block" onClick={() => setSection("backup")}>
          <Icon name="history" size={13} /> Manage snapshots
        </Button>
        <div className="field-hint" style={{ fontSize: 11, lineHeight: 1.4 }}>
          JSON export excludes voice audio and API keys.
        </div>
      </div>

      <div className="rail-footer">
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
          <span style={{ fontWeight: 500, color: "var(--text-secondary)" }}>TNM · The New Me</span>
          <span className="num" style={{ color: "var(--text-muted)" }}>
            v0.1.0
          </span>
        </div>
      </div>
    </>
  );

  return (
    <PageShell rail={rail}>
      <PageHead
        title="Settings"
        subtitle="Local-first storage, AI providers & voice"
        actions={
          <Button variant="primary" size="sm" onClick={() => navigate({ to: "/today" })}>
            Done
          </Button>
        }
      />

      <div className="tnm-tab-list" role="tablist" aria-label="Settings sections">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={section === s.id}
            className={`tnm-tab${section === s.id ? " is-active" : ""}`}
            onClick={() => setSection(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === "ai-providers" && <AiProvidersCard />}
      {section === "ai-voice" && <VoiceSettingsCard />}
      {section === "ai-usage" && <AiUsageCard />}

      {section === "general" && (
        <div className="section-block">
          <span className="eyebrow">GENERAL</span>
          <div className="hairline-list">
            <SettingRow title="Wake-up time" hint="When your planning day starts">
              <div className="setting-control narrow">
                <TimeField
                  value={settings.wake_up_time ?? "07:00"}
                  onChange={(v) => save({ wake_up_time: v })}
                  ariaLabel="Wake-up time"
                />
              </div>
            </SettingRow>
            <SettingRow
              title="Backup retention"
              hint="Snapshots kept before the oldest is pruned. Automatic snapshots run once per weekend."
            >
              <div className="setting-control narrow">
                <Input
                  inputMode="numeric"
                  min={1}
                  value={backupKeep}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^\d]/g, "");
                    setBackupKeep(clean);
                    if (clean && Number(clean) >= 1) save({ backup_keep: clean });
                  }}
                  onBlur={() => {
                    const clamped = Math.max(1, Number(backupKeep) || 1);
                    setBackupKeep(String(clamped));
                    save({ backup_keep: String(clamped) });
                  }}
                />
              </div>
            </SettingRow>
            <SettingRow
              title="Snapshots are encrypted"
              hint="Set a passphrase under Backups to encrypt new snapshots"
            >
              <span className={`chip ${settings.backup_passphrase ? "chip-green" : "chip-neutral"}`}>
                {settings.backup_passphrase ? "On" : "Off"}
              </span>
            </SettingRow>
          </div>
        </div>
      )}

      {section === "currency" && (
        <div className="section-block">
          <span className="eyebrow">CURRENCY</span>
          <div className="hairline-list">
            <SettingRow
              title="Display currency"
              hint="Every amount you enter and see uses this currency"
            >
              <div className="setting-control">
                <ComboboxField
                  key={code}
                  value={code}
                  onChange={(value) => save({ currency: value })}
                  options={currencies}
                  placeholder="Display currency"
                  ariaLabel="Display currency"
                />
              </div>
            </SettingRow>
            <SettingRow
              title="Exchange rates"
              hint={
                code === "USD"
                  ? `Amounts are stored in USD · rates updated ${ratesAt}`
                  : `1 USD = ${rate.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${code} · updated ${ratesAt}`
              }
            >
              <div style={{ display: "flex", alignItems: "flex-end", gap: 6, flexDirection: "column" }}>
                <Button size="sm" variant="secondary" onClick={refreshRates} disabled={ratesBusy}>
                  <Icon name="refresh" size={13} /> {ratesBusy ? "Fetching…" : "Refresh rates"}
                </Button>
                {ratesError && <span className="field-error">{ratesError}</span>}
              </div>
            </SettingRow>
            <SettingRow
              title="Show kept as an amount"
              hint="Show the money you kept instead of the kept percentage"
            >
              <Switch
                checked={(settings.kept_display ?? "percent") === "amount"}
                onChange={(checked) => save({ kept_display: checked ? "amount" : "percent" })}
                label="Show kept as an amount"
              />
            </SettingRow>
          </div>
        </div>
      )}

      {section === "backup" && (
        <div className="section-block">
          <span className="eyebrow">DATA &amp; WEEKEND BACKUPS</span>
          <div className="hairline-list">
            <SettingRow
              title="Backup folder"
              hint={settings.backup_folder || "No folder chosen yet"}
            >
              <div style={{ display: "flex", gap: 8 }}>
                <Button size="sm" variant="secondary" onClick={pickFolder}>
                  <Icon name="folder" size={13} /> Choose
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={async () => {
                    try {
                      const r = await api.backupNow();
                      setStatus(`Backed up to ${r.file}`);
                      setError("");
                      await qc.invalidateQueries({ queryKey: ["settings"] });
                      refresh();
                      toast({ type: "success", title: "Backup saved", description: r.file });
                    } catch (e) {
                      setError(String(e));
                      toast({ type: "error", title: "Backup failed", description: String(e) });
                    }
                  }}
                >
                  <Icon name="download" size={13} /> Back up now
                </Button>
              </div>
            </SettingRow>
            <SettingRow
              title="Last backup"
              hint={
                settings.last_backup_at
                  ? new Date(settings.last_backup_at).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "Never backed up"
              }
            >
              <span className="field-hint num">
                {settings.backup_folder ? `${backups.length} snapshots kept` : "Choose a folder first"}
              </span>
            </SettingRow>
            <SettingRow
              title="Passphrase"
              hint="Optional. Encrypts new snapshots with AES-256-GCM + Argon2id; AI keys never enter backups"
            >
              <div className="setting-control">
                <Input
                  type="password"
                  placeholder="No passphrase"
                  value={settings.backup_passphrase ?? ""}
                  onChange={(e) => save({ backup_passphrase: e.target.value })}
                />
              </div>
            </SettingRow>
            <SettingRow
              title="Export workspace"
              hint="Download JSON of themes, goals, tasks, time, money and routines (excludes voice audio)."
            >
              <Button size="sm" variant="secondary" onClick={exportJson}>
                <Icon name="download" size={13} /> Export JSON
              </Button>
            </SettingRow>
          </div>

          {(status || error) && (
            <div className={error ? "field-error" : "field-hint"}>{error || status}</div>
          )}

          <div style={{ marginTop: 8 }}>
            <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
              <span className="eyebrow">SNAPSHOTS ({backups.length})</span>
              <span className="spacer" />
              <button type="button" className="icon-btn" aria-label="Refresh snapshots" onClick={refresh}>
                <Icon name="refresh" size={13} />
              </button>
            </div>
            {backups.length === 0 && (
              <div className="field-hint">
                No snapshots yet. Automatic snapshots run once per weekend.
              </div>
            )}
            {backups.map((b) => (
              <div className="snapshot" key={b.name}>
                <Icon name="database" size={14} />
                <span className="meta num">
                  {b.name} · {(b.bytes / 1024).toFixed(0)} KB ·{" "}
                  {b.modified.slice(0, 16).replace("T", " ")}
                  {b.encrypted ? " · encrypted" : ""}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setRestoreName(b.name);
                    setPass("");
                    setError("");
                  }}
                >
                  Restore
                </Button>
              </div>
            ))}
          </div>

          {restoreName && (
            <Alert
              type="warning"
              title={`Restore ${restoreName}?`}
              description="Replaces everything in TNM. A safety copy of the current database is written first."
              actions={
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  <div style={{ flex: "1 1 200px" }}>
                    <Input
                      type="password"
                      placeholder="Passphrase if encrypted"
                      value={pass}
                      onChange={(e) => setPass(e.target.value)}
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      try {
                        const r = await api.restoreBackup(restoreName, pass);
                        setStatus(`Restored. Safety copy: ${r.safety_copy}`);
                        setError("");
                        setRestoreName("");
                        await qc.invalidateQueries();
                        toast({
                          type: "success",
                          title: "Backup restored",
                          description: `Safety copy saved: ${r.safety_copy}`,
                        });
                      } catch (e) {
                        setError(String(e));
                        toast({ type: "error", title: "Restore failed", description: String(e) });
                      }
                    }}
                  >
                    Yes, restore
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRestoreName("")}>
                    Cancel
                  </Button>
                </div>
              }
            />
          )}
        </div>
      )}

      {section === "review" && (
        <div className="section-block">
          <span className="eyebrow">WEEKLY REVIEW</span>
          <div className="hairline-list">
            <SettingRow
              title="Review time"
              hint="Default is Sunday at 6:00 PM; the banner opens the weekly report"
            >
              <div className="setting-control narrow">
                <TimeField
                  value={settings.review_time ?? "18:00"}
                  onChange={(v) => save({ review_time: v })}
                  ariaLabel="Review time"
                />
              </div>
            </SettingRow>
            <SettingRow
              title="Weekly review reminder"
              hint="Show an in-app banner and native Windows notification on Sundays"
            >
              <Switch
                checked={(settings.review_enabled ?? "1") === "1"}
                onChange={(checked) => save({ review_enabled: checked ? "1" : "0" })}
                label="Weekly review reminder"
              />
            </SettingRow>
          </div>
        </div>
      )}
    </PageShell>
  );
}

/* ----------------------------------------------------------- First Run Page */

export function FirstRunPage() {
  const { data: settings } = useSettings();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const themeMut = useThemeMut();
  const goalMut = useGoalMut();

  const [folder, setFolder] = useState("");
  const [wake, setWake] = useState("07:00");
  const [review, setReview] = useState("18:00");
  const [theme, setTheme] = useState("");
  const [color, setColor] = useState(SWATCHES[0]);
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!settings || hydrated) return;
    setHydrated(true);
    if (settings.backup_folder) setFolder(String(settings.backup_folder));
    if (settings.wake_up_time) setWake(String(settings.wake_up_time));
    if (settings.review_time) setReview(String(settings.review_time));
  }, [settings, hydrated]);

  const finish = async (skip = false, openAiSetup = false) => {
    setBusy(true);
    setError("");
    try {
      if (!skip) {
        let themeId: number | null = null;
        if (theme.trim()) {
          const { id } = await themeMut.insert.mutateAsync({ name: theme.trim(), color });
          themeId = id;
        } else if (goal.trim()) {
          const { id } = await themeMut.insert.mutateAsync({ name: "General", color });
          themeId = id;
        }
        if (goal.trim() && themeId) {
          await goalMut.insert.mutateAsync({
            title: goal.trim(),
            horizon: "month",
            deadline: null,
            theme_id: themeId,
            status: "active",
            notes: "",
          });
        }
        await api.setSettings({
          backup_folder: folder,
          wake_up_time: wake,
          review_time: review,
          first_run_done: "1",
        });
      } else {
        await api.setSettings({ first_run_done: "1" });
      }
      qc.setQueryData<Record<string, string>>(["settings"], (prev) => ({
        ...(prev ?? {}),
        backup_folder: skip ? prev?.backup_folder ?? "" : folder,
        wake_up_time: skip ? prev?.wake_up_time ?? "07:00" : wake,
        review_time: skip ? prev?.review_time ?? "18:00" : review,
        first_run_done: "1",
      }));
      await qc.invalidateQueries({ queryKey: ["settings"] });
      if (openAiSetup) {
        navigate({ to: "/settings", search: { section: "ai-providers" } });
      } else {
        navigate({ to: "/today" });
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="first-run-shell">
      <div className="first-run-card">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <TnmLogo size={26} />
          <span className="tb-wordmark" style={{ fontSize: 15 }}>
            TNM
          </span>
          <span className="field-hint">· The New Me</span>
        </div>

        <div>
          <h1 className="page-title" style={{ fontSize: 24 }}>
            Set up your workspace
          </h1>
          <p className="field-hint" style={{ marginTop: 6, lineHeight: 1.5 }}>
            Tasks, time, money and daily non-negotiables live in a SQLite file you own. Optionally
            connect Anthropic, OpenAI, Google Gemini, or a local model for TNM AI.
          </p>
        </div>

        <div className="modal-stack">
          <div className="field">
            <span className="field-label">Backup folder</span>
            <div style={{ display: "flex", gap: 8 }}>
              <Input
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="C:\Users\you\OneDrive\TNM-backups"
              />
              <Button
                variant="secondary"
                onClick={async () => {
                  const r = await api.pickBackupFolder();
                  if (r.path) setFolder(r.path);
                }}
              >
                Choose…
              </Button>
            </div>
            <span className="field-hint">
              A Drive, OneDrive or Dropbox folder keeps snapshots off this laptop.
            </span>
          </div>

          <div className="modal-grid">
            <div className="field">
              <span className="field-label">Wake-up time</span>
              <TimeField value={wake} onChange={setWake} ariaLabel="Wake-up time" />
            </div>
            <div className="field">
              <span className="field-label">Weekly review time</span>
              <TimeField value={review} onChange={setReview} ariaLabel="Weekly review time" />
            </div>
          </div>

          <div className="field">
            <span className="field-label">First theme</span>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 180 }}>
                <Input
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  placeholder="Product, Health, Finance…"
                />
              </div>
              <div className="swatch-row">
                {SWATCHES.map((s) => (
                  <button
                    type="button"
                    key={s}
                    className={`swatch${s === color ? " active" : ""}`}
                    style={{ background: s }}
                    aria-label={`Colour ${s}`}
                    onClick={() => setColor(s)}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="field">
            <span className="field-label">First goal (optional)</span>
            <Input
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Launch TNM v1"
            />
          </div>

          {error && <div className="field-error">{error}</div>}

          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
            <Button variant="primary" className="btn-block" disabled={busy} onClick={() => finish(false, false)}>
              <Icon name="check" size={14} weight="bold" /> {busy ? "Setting up…" : "Finish setup"}
            </Button>
            <Button variant="secondary" className="btn-block" disabled={busy} onClick={() => finish(false, true)}>
              <Icon name="sparkles" size={14} /> Finish &amp; connect an AI provider
            </Button>
            <Button variant="ghost" className="btn-block" disabled={busy} onClick={() => finish(true, false)}>
              Skip for now
            </Button>
          </div>

          <div className="field-hint" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5 }}>
            <Icon name="shield" size={14} />
            <span>Your data stays on this device. API keys are encrypted locally.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
