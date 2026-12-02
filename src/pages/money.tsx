import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { localDayOfIso, mondayOf, todayLocal, type Row } from "../lib/api";
import {
  captureWeeklySnapshot,
  useCurrency,
  useGoals,
  useMoney,
  useMoneyMut,
  useRoutineLogs,
  useRoutines,
  useSettings,
  useTasks,
  useThemes,
  useTimeEntries,
  useWeeklyReports,
} from "../lib/hooks";
import {
  Button,
  Icon,
  Input,
  Modal,
  Money,
  PageHead,
  PageShell,
  Progress,
  RailHeader,
  SegmentedControl,
  currentMonth,
  entryMinutes,
  fmtDateShort,
  fmtHours,
  fmtMonth,
  localDay,
  shiftMonth,
  useToast,
} from "../components/ui";
import { MoneyEdit, monthEntries, downloadFile } from "./money-edit";

/* --------------------------------------------------------------- Money Page */

export function MoneyPage() {
  const { data: entries = [] } = useMoney();
  const { data: settings = {} } = useSettings();
  const { data: goals = [] } = useGoals();
  const { data: tasks = [] } = useTasks();
  const { code, digits, display, toBase, partsOf } = useCurrency();
  const mut = useMoneyMut();
  const { toast } = useToast();

  const [month, setMonth] = useState(currentMonth());
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"in" | "out">("out");
  const [desc, setDesc] = useState("");
  const [date, setDate] = useState(todayLocal());
  const [link, setLink] = useState("");
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState<Row | null>(null);
  const [filterDir, setFilterDir] = useState<"all" | "in" | "out">("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const today = todayLocal();
    if (month === currentMonth()) {
      setDate(today);
    } else if (!date.startsWith(month)) {
      setDate(`${month}-01`);
    }
  }, [month]);

  const rows = monthEntries(entries, month);
  const filteredRows = rows.filter((e) => {
    if (filterDir !== "all" && e.direction !== filterDir) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const catHit = String(e.category).toLowerCase().includes(q);
      const noteHit = String(e.note ?? "").toLowerCase().includes(q);
      if (!catHit && !noteHit) return false;
    }
    return true;
  });

  const inDisplay = rows
    .filter((e) => e.direction === "in")
    .reduce((s, e) => s + display(Number(e.amount_minor)), 0);
  const outDisplay = rows
    .filter((e) => e.direction === "out")
    .reduce((s, e) => s + display(Number(e.amount_minor)), 0);
  const leftDisplay = inDisplay - outDisplay;
  const kept = inDisplay > 0 ? Math.max(0, (leftDisplay / inDisplay) * 100) : 0;
  const keptLabel = kept === 0 ? "0" : kept % 1 === 0 ? String(kept) : kept.toFixed(1);
  const inCount = rows.filter((e) => e.direction === "in").length;
  const outCount = rows.filter((e) => e.direction === "out").length;

  const taskById = new Map(tasks.map((t) => [Number(t.id), t]));
  const goalById = new Map(goals.map((g) => [Number(g.id), g]));

  const resolveGoalId = (e: Row): number | null => {
    if (e.goal_id) return Number(e.goal_id);
    if (e.task_id) {
      const t = taskById.get(Number(e.task_id));
      if (t?.goal_id) return Number(t.goal_id);
    }
    return null;
  };

  const byCat = [
    ...rows
      .filter((e) => e.direction === "out")
      .reduce((m, e) => {
        const k = String(e.category);
        m.set(k, (m.get(k) ?? 0) + Number(e.amount_minor));
        return m;
      }, new Map<string, number>()),
  ].sort((a, b) => b[1] - a[1]);
  const totalOutMinor = byCat.reduce((s, [, v]) => s + v, 0);
  const maxCat = byCat[0]?.[1] ?? 1;

  const byGoal = [
    ...rows.reduce((m, e) => {
      const gid = resolveGoalId(e);
      const key = gid ? String(goalById.get(gid)?.title ?? "Goal") : "Unlinked";
      const cur = m.get(key) ?? { in: 0, out: 0 };
      if (e.direction === "in") cur.in += Number(e.amount_minor);
      else cur.out += Number(e.amount_minor);
      m.set(key, cur);
      return m;
    }, new Map<string, { in: number; out: number }>()),
  ].sort((a, b) => b[1].out - a[1].out);

  const recentCategories = Array.from(
    new Set([
      ...entries.slice().reverse().map((e) => String(e.category)),
      ...(direction === "in" ? ["Salary", "Freelance", "Refund"] : ["Food", "Groceries", "Transport", "Software", "Rent"]),
    ]),
  ).slice(0, 6);

  const linkOptions = [
    { value: "", label: "Goal" },
    ...goals.map((g) => ({ value: `goal:${g.id}`, label: String(g.title) })),
    ...tasks.slice(-20).map((t) => ({ value: `task:${t.id}`, label: `Task · ${String(t.title)}` })),
  ];

  const currencySym = partsOf(0).symbol || code;

  const add = async (ev?: React.FormEvent) => {
    ev?.preventDefault();
    setFormError("");
    const parsed = parseFloat(amount.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFormError("Enter a positive amount.");
      return;
    }
    const minor = toBase(parsed);
    if (minor <= 0) {
      setFormError("Amount is too small to record.");
      return;
    }
    const rawDesc = desc.trim();
    if (!rawDesc) {
      setFormError("Category or note is required.");
      return;
    }
    const sepIdx = rawDesc.indexOf("·");
    const category = sepIdx !== -1 ? rawDesc.slice(0, sepIdx).trim() : rawDesc.split(",")[0].trim();
    const note =
      sepIdx !== -1
        ? rawDesc.slice(sepIdx + 1).trim()
        : rawDesc.includes(",")
          ? rawDesc.slice(rawDesc.indexOf(",") + 1).trim()
          : "";

    const [kind, id] = link ? link.split(":") : ["", ""];
    const entryDate = date || todayLocal();
    await mut.insert.mutateAsync({
      amount_minor: minor,
      direction,
      category: category || rawDesc,
      note,
      date: entryDate,
      task_id: kind === "task" ? Number(id) : null,
      goal_id: kind === "goal" ? Number(id) : null,
    });
    setAmount("");
    setDesc("");
    setLink("");
    if (!entryDate.startsWith(month)) {
      toast({
        type: "information",
        title: "Entry added",
        description: `Logged under ${fmtMonth(entryDate.slice(0, 7) + "-01")}.`,
      });
    } else {
      toast({ type: "success", title: "Money entry logged" });
    }
  };

  const exportCsv = () => {
    const header = ["Date", "Direction", "Category", `Amount (${code})`, "Goal", "Note"];
    const csvRows = [...rows]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map((e) => {
        const gid = resolveGoalId(e);
        const goalTitle = gid ? String(goalById.get(gid)?.title ?? "") : "";
        const amt = display(Number(e.amount_minor)).toFixed(digits);
        return [
          String(e.date),
          String(e.direction),
          String(e.category),
          e.direction === "out" ? `-${amt}` : amt,
          goalTitle,
          String(e.note ?? ""),
        ]
          .map((cell) => `"${cell.replace(/"/g, '""')}"`)
          .join(",");
      });
    downloadFile(`tnm-money-${month}.csv`, [header.join(","), ...csvRows].join("\n"), "text/csv;charset=utf-8");
    toast({ type: "success", title: `Exported ${rows.length} entries to CSV` });
  };

  const goalsTouched = new Set(rows.map(resolveGoalId).filter(Boolean).map(String)).size;
  const catColors = ["var(--text-primary)", "var(--success)", "var(--accent)", "var(--warning)", "#5B6B7C"];

  const rail = (
    <>
      <RailHeader title="SPENDING BREAKDOWN" />

      <div className="rail-section">
        {byCat.length === 0 ? (
          <div className="field-hint">No spending this month.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            {byCat.slice(0, 6).map(([name, value], idx) => {
              const share = totalOutMinor ? Math.round((value / totalOutMinor) * 100) : 0;
              return (
                <div key={name} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ flex: 1, fontSize: 12.5, fontWeight: 500 }}>{name}</span>
                    <span className="field-hint num" style={{ color: "var(--text-secondary)" }}>
                      <Money minor={value} hideSign />
                    </span>
                    <span className="field-hint num" style={{ width: 28, textAlign: "right", fontSize: 11 }}>
                      {share}%
                    </span>
                  </div>
                  <Progress
                    value={Math.round((value / maxCat) * 100)}
                    color={catColors[idx % catColors.length]}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rail-section">
        <span className="eyebrow">BY GOAL</span>
        {byGoal.length === 0 ? (
          <div className="field-hint">Link an entry to a goal to see it here.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {byGoal.map(([name, v]) => {
              const net = v.in - v.out;
              return (
                <div
                  key={name}
                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
                >
                  <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--text-secondary)" }}>
                    {name}
                  </span>
                  <span
                    className="num"
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: net >= 0 ? "var(--success)" : "var(--danger)",
                    }}
                  >
                    <Money minor={net} hideSign />
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rail-footer">
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
          <span style={{ color: "var(--text-muted)" }}>Display currency</span>
          <strong className="num">
            {code} ({currencySym})
          </strong>
        </div>
        <div className="field-hint" style={{ fontSize: 11 }}>
          Stored locally in SQLite · Base USD
        </div>
      </div>
    </>
  );

  return (
    <PageShell rail={rail}>
      <PageHead
        title="Money"
        subtitle={fmtMonth(month + "-01")}
        meta={
          <>
            <span className="num">
              {rows.length} {rows.length === 1 ? "entry" : "entries"}
            </span>
            <span className="meta-sep">·</span>
            <span className="num">
              {goalsTouched} {goalsTouched === 1 ? "goal" : "goals"} linked
            </span>
            <span className="meta-sep">·</span>
            <span>Display in {code}</span>
          </>
        }
        actions={
          <>
            {rows.length > 0 && (
              <Button variant="secondary" size="sm" onClick={exportCsv}>
                <Icon name="download" size={13} /> CSV
              </Button>
            )}
            <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Button variant="ghost" size="sm" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
                <Icon name="chevronLeft" size={13} />
              </Button>
              <span className="num" style={{ fontSize: 12.5, fontWeight: 500, padding: "0 4px" }}>
                {new Date(month + "-01T12:00:00").toLocaleDateString(undefined, {
                  month: "short",
                  year: "numeric",
                })}
              </span>
              <Button variant="ghost" size="sm" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
                <Icon name="chevronRight" size={13} />
              </Button>
            </div>
          </>
        }
      />

      {/* Cashflow Strip: smaller currency sign, no +/- prefixes, green inflow / red outflow, Bai Jamjuree */}
      <div className="cashflow-strip">
        <div className="cashflow-cell">
          <span className="eyebrow" style={{ color: "var(--text-muted)" }}>
            INFLOW
          </span>
          <div className="cashflow-val is-in">
            <Money amount={inDisplay} hideSign />
          </div>
          <span className="field-hint num">
            {inCount} {inCount === 1 ? "deposit" : "deposits"}
          </span>
        </div>
        <div className="cashflow-cell">
          <span className="eyebrow" style={{ color: "var(--text-muted)" }}>
            OUTFLOW
          </span>
          <div className="cashflow-val is-out">
            <Money amount={outDisplay} hideSign />
          </div>
          <span className="field-hint num">
            {outCount} {outCount === 1 ? "expense" : "expenses"}
          </span>
        </div>
        <div className="cashflow-cell">
          <span className="eyebrow" style={{ color: "var(--text-muted)" }}>
            KEPT THIS MONTH
          </span>
          <div className="cashflow-val">
            <Money amount={leftDisplay} hideSign />
          </div>
          <div>
            <span className="chip chip-green num">{keptLabel}% kept</span>
          </div>
        </div>
      </div>

      {/* Hairline-divided Quick Log Bar */}
      <form className="money-quick-bar" onSubmit={add}>
        <div className="mq-zone mq-dir">
          <button
            type="button"
            className={`mq-dir-btn${direction === "out" ? " is-active" : ""}`}
            onClick={() => setDirection("out")}
          >
            <span
              className="mq-dir-dot"
              style={{ background: direction === "out" ? "var(--danger)" : "var(--border-strong)" }}
            />
            Out
          </button>
          <button
            type="button"
            className={`mq-dir-btn${direction === "in" ? " is-active" : ""}`}
            onClick={() => setDirection("in")}
          >
            <span
              className="mq-dir-dot"
              style={{ background: direction === "in" ? "var(--success)" : "var(--border-strong)" }}
            />
            In
          </button>
        </div>

        <div className="mq-zone mq-amt">
          <span className="mq-cur num">{currencySym}</span>
          <input
            type="text"
            inputMode="decimal"
            className="mq-amt-input"
            placeholder={digits ? `0.${"0".repeat(digits)}` : "0"}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setFormError("");
            }}
          />
        </div>

        <div className="mq-zone mq-desc">
          <input
            type="text"
            className="mq-desc-input"
            placeholder="Category or note — e.g. Groceries · Trader Joe's…"
            value={desc}
            onChange={(e) => {
              setDesc(e.target.value);
              setFormError("");
            }}
          />
        </div>

        <div className="mq-meta">
          <select
            className="mq-ghost-select"
            aria-label="Goal or task"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          >
            {linkOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Entry date"
            className="mq-date-input"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>

        <Button
          variant="primary"
          size="sm"
          type="submit"
          disabled={!amount.trim() || !desc.trim() || mut.insert.isPending}
        >
          <Icon name="plus" size={12} /> Log
        </Button>
      </form>

      {(recentCategories.length > 0 || formError) && (
        <div className="quick-cats-row">
          {recentCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`quick-cat-chip${desc.toLowerCase().startsWith(cat.toLowerCase()) ? " is-active" : ""}`}
              onClick={() => setDesc(cat)}
            >
              {cat}
            </button>
          ))}
          {formError && <span className="field-error">{formError}</span>}
        </div>
      )}

      <div className="filter-strip">
        <div className="filter-pills">
          {(
            [
              ["all", "All"],
              ["out", "Expenses"],
              ["in", "Income"],
            ] as const
          ).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              className={`filter-pill${filterDir === val ? " active" : ""}`}
              onClick={() => setFilterDir(val)}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="filter-search">
          <Icon name="search" size={13} className="filter-search-icon" />
          <Input
            placeholder="Search ledger…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="section-block">
        <div className="section-head">
          <span className="eyebrow">LEDGER</span>
          <span className="section-count">{filteredRows.length}</span>
        </div>

        {filteredRows.length === 0 ? (
          <div className="empty" style={{ borderTop: "1px solid var(--border-hairline)" }}>
            <Icon name="wallet" size={20} />
            <div className="empty-title">
              {rows.length === 0 ? "No money logged this month" : "No matching entries"}
            </div>
            <div>
              {rows.length === 0
                ? "Log an entry above — it stays on this device."
                : "Try clearing your search or direction filter."}
            </div>
          </div>
        ) : (
          <div className="hairline-list">
            {[...filteredRows]
              .sort((a, b) => String(b.date).localeCompare(String(a.date)) || Number(b.id) - Number(a.id))
              .map((e) => {
                const gid = resolveGoalId(e);
                const goal = gid ? goalById.get(gid) : undefined;
                const linkedTask = e.task_id ? taskById.get(Number(e.task_id)) : undefined;
                const isIn = e.direction === "in";
                const sub = [
                  e.note && String(e.note).trim() ? String(e.note) : null,
                  goal ? String(goal.title) : linkedTask ? String(linkedTask.title) : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div className="ledger-row" key={e.id} onClick={() => setEditing(e)}>
                    <span className="ledger-date num">{fmtDateShort(String(e.date))}</span>
                    <span
                      className="theme-dot"
                      style={{ background: isIn ? "var(--success)" : "var(--danger)" }}
                    />
                    <div className="ledger-copy">
                      <span className="ledger-cat">{String(e.category)}</span>
                      {sub && <span className="ledger-note">{sub}</span>}
                    </div>
                    <span className={`ledger-amt ${isIn ? "is-in" : "is-out"}`}>
                      <Money amount={display(Number(e.amount_minor))} hideSign />
                    </span>
                    <Icon name="edit" size={13} style={{ color: "var(--border-strong)" }} />
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {editing && (
        <MoneyEdit
          entry={editing}
          goals={goals}
          tasks={tasks}
          onClose={() => setEditing(null)}
        />
      )}
    </PageShell>
  );
}

/* ------------------------------------------------------------- Reports Page */

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function bounds(mode: "week" | "month", offset: number) {
  const now = new Date();
  if (mode === "week") {
    const monday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - ((now.getDay() + 6) % 7) + offset * 7,
    );
    const end = new Date(monday);
    end.setDate(monday.getDate() + 6);
    const prev = new Date(monday);
    prev.setDate(monday.getDate() - 7);
    const prevEnd = new Date(prev);
    prevEnd.setDate(prev.getDate() + 6);
    return {
      start: iso(monday),
      end: iso(end),
      prevStart: iso(prev),
      prevEnd: iso(prevEnd),
    };
  }
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  const prev = new Date(start.getFullYear(), start.getMonth() - 1, 1);
  const prevEnd = new Date(start.getFullYear(), start.getMonth(), 0);
  return {
    start: iso(start),
    end: iso(end),
    prevStart: iso(prev),
    prevEnd: iso(prevEnd),
  };
}

const rangeLabel = (mode: "week" | "month", start: string, end: string) =>
  mode === "week"
    ? `${fmtDateShort(start)} – ${fmtDateShort(end)}, ${end.slice(0, 4)}`
    : new Date(start + "T12:00:00").toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });

const inRange = (d: string, a: string, b: string) => d >= a && d <= b;

function SnapshotModal({ report, onClose }: { report: Row; onClose: () => void }) {
  let snap: { tasks?: Row[]; entries?: Row[]; money?: Row[]; at?: string } = {};
  try {
    snap = JSON.parse(String(report.snapshot_json));
  } catch {
    /* ignore */
  }
  const snapTasks = snap.tasks ?? [];
  const snapEntries = snap.entries ?? [];
  const snapMoney = snap.money ?? [];
  const doneCount = snapTasks.filter((t) => t.status === "done").length;
  const totalMins = snapEntries.reduce((s, e) => s + entryMinutes(e), 0);
  const inMinor = snapMoney
    .filter((m) => m.direction === "in")
    .reduce((s, m) => s + Number(m.amount_minor), 0);
  const outMinor = snapMoney
    .filter((m) => m.direction === "out")
    .reduce((s, m) => s + Number(m.amount_minor), 0);

  return (
    <Modal
      title={`Week of ${fmtDateShort(String(report.week_start))}`}
      label="Saved weekly snapshot"
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {snap.at && (
        <div className="field-hint">
          Captured {new Date(snap.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
        </div>
      )}
      <div className="cashflow-strip">
        <div className="cashflow-cell">
          <span className="eyebrow">Tasks</span>
          <div className="cashflow-val num" style={{ fontSize: 20 }}>
            {doneCount}/{snapTasks.length}
          </div>
        </div>
        <div className="cashflow-cell">
          <span className="eyebrow">Time</span>
          <div className="cashflow-val num" style={{ fontSize: 20 }}>
            {fmtHours(totalMins)}
          </div>
        </div>
        <div className="cashflow-cell">
          <span className="eyebrow">Net</span>
          <div
            className={`cashflow-val ${inMinor - outMinor >= 0 ? "is-in" : "is-out"}`}
            style={{ fontSize: 20 }}
          >
            <Money minor={Math.abs(inMinor - outMinor)} hideSign />
          </div>
        </div>
      </div>

      <div>
        <div className="field-label" style={{ marginBottom: 6 }}>
          Tasks in snapshot ({snapTasks.length})
        </div>
        {snapTasks.length === 0 && <div className="field-hint">No tasks recorded in this week.</div>}
        {snapTasks.slice(0, 20).map((t) => (
          <div className="snapshot" key={t.id}>
            <span className="meta">
              {String(t.title)} · {fmtDateShort(String(t.planned_date))}
            </span>
            <span className={`chip ${t.status === "done" ? "chip-green" : "chip-neutral"}`}>
              {t.status === "done" ? "Done" : "Planned"}
            </span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function ReportsPage() {
  const { display } = useCurrency();
  const qc = useQueryClient();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"week" | "month">("week");
  const [offset, setOffset] = useState(0);
  const [savingSnap, setSavingSnap] = useState(false);
  const [inspecting, setInspecting] = useState<Row | null>(null);

  const { data: tasks = [] } = useTasks();
  const { data: entries = [] } = useTimeEntries();
  const { data: moneyRows = [] } = useMoney();
  const { data: themes = [] } = useThemes();
  const { data: reports = [] } = useWeeklyReports();
  const { data: routines = [] } = useRoutines();
  const { data: logs = [] } = useRoutineLogs();
  const { data: settings = {} } = useSettings();
  const { start, end, prevStart, prevEnd } = bounds(mode, offset);

  const current = tasks.filter((t) => inRange(String(t.planned_date), start, end));
  const done = current.filter((t) => t.status === "done").length;
  const compPct = current.length ? Math.round((done / current.length) * 100) : 0;
  const taskById = new Map(tasks.map((t) => [Number(t.id), t]));

  const entriesIn = (a: string, b: string) =>
    entries.filter((e) => inRange(localDay(String(e.start_utc)), a, b));
  const curEntries = entriesIn(start, end);
  const prevEntries = entriesIn(prevStart, prevEnd);
  const totalMins = curEntries.reduce((s, e) => s + entryMinutes(e), 0);
  const prevMins = prevEntries.reduce((s, e) => s + entryMinutes(e), 0);
  const monthStart = new Date(start + "T12:00:00");
  const days =
    mode === "week" ? 7 : new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
  const deltaMins = totalMins - prevMins;

  const moneyIn = (a: string, b: string) =>
    moneyRows
      .filter((e) => e.direction === "in" && inRange(String(e.date), a, b))
      .reduce((s, e) => s + Number(e.amount_minor), 0);
  const moneyOut = (a: string, b: string) =>
    moneyRows
      .filter((e) => e.direction === "out" && inRange(String(e.date), a, b))
      .reduce((s, e) => s + Number(e.amount_minor), 0);
  const curIn = moneyIn(start, end);
  const curOut = moneyOut(start, end);

  const themeForTask = (t?: Row) => themes.find((th) => Number(th.id) === Number(t?.theme_id));
  const themeName = (t?: Row) => (t ? String(themeForTask(t)?.name ?? "Unaligned") : "Unaligned");

  const timeByTheme = [
    ...curEntries.reduce((m, e) => {
      const k = themeName(taskById.get(Number(e.task_id)));
      m.set(k, (m.get(k) ?? 0) + entryMinutes(e));
      return m;
    }, new Map<string, number>()),
  ].sort((a, b) => b[1] - a[1]);

  const unalignedTime = timeByTheme.find(([k]) => k === "Unaligned")?.[1] ?? 0;
  const splitLabels = [
    ...themes.map((t) => String(t.name)),
    ...(unalignedTime > 0 ? ["Unaligned"] : []),
  ];
  const splitColor = (label: string) => {
    if (label === "Unaligned") return "var(--border-strong)";
    return String(themes.find((t) => String(t.name) === label)?.color ?? "var(--accent)");
  };

  const buckets =
    mode === "week"
      ? Array.from({ length: 7 }, (_, i) => {
          const d = new Date(start + "T12:00:00");
          d.setDate(d.getDate() + i);
          const day = iso(d);
          const list = tasks.filter((t) => String(t.planned_date) === day);
          return {
            label: d.toLocaleDateString(undefined, { weekday: "short" }),
            planned: list.length,
            done: list.filter((t) => t.status === "done").length,
          };
        })
      : Array.from({ length: Math.ceil(days / 7) }, (_, i) => {
          const from = new Date(start + "T12:00:00");
          from.setDate(from.getDate() + i * 7);
          const to = new Date(from);
          to.setDate(from.getDate() + 6);
          const clampedTo = iso(to) > end ? end : iso(to);
          const list = tasks.filter((t) => inRange(String(t.planned_date), iso(from), clampedTo));
          return {
            label: `W${i + 1}`,
            planned: list.length,
            done: list.filter((t) => t.status === "done").length,
          };
        });
  const maxBucket = Math.max(1, ...buckets.map((b) => b.planned));

  // Routine consistency summary
  const today = todayLocal();
  const doneIndex = new Map<string, Set<number>>();
  for (const log of logs) {
    const day = String(log.date ?? "");
    const set = doneIndex.get(day) ?? new Set<number>();
    set.add(Number(log.routine_id));
    doneIndex.set(day, set);
  }
  const periodEnd = end > today ? today : end;
  const periodDays: string[] = [];
  let cursor = start;
  while (cursor <= periodEnd && periodDays.length < 62) {
    periodDays.push(cursor);
    const next = new Date(cursor + "T12:00:00");
    next.setDate(next.getDate() + 1);
    cursor = iso(next);
  }
  const createdDay = (r: Row) => {
    const raw = String(r.created_at ?? "");
    if (!raw) return "";
    return raw.length === 10 ? raw : localDayOfIso(raw);
  };
  let doneRoutinesTotal = 0;
  let eligibleRoutinesTotal = 0;
  let perfectDays = 0;
  for (const day of periodDays) {
    const eligible = routines.filter(
      (r) =>
        createdDay(r) <= day &&
        (Number(r.active) === 1 || (doneIndex.get(day)?.has(Number(r.id)) ?? false)),
    );
    const set = doneIndex.get(day) ?? new Set<number>();
    const dCount = eligible.filter((r) => set.has(Number(r.id))).length;
    eligibleRoutinesTotal += eligible.length;
    doneRoutinesTotal += dCount;
    if (eligible.length > 0 && dCount === eligible.length) perfectDays++;
  }
  const routinePct = eligibleRoutinesTotal
    ? Math.round((doneRoutinesTotal / eligibleRoutinesTotal) * 100)
    : 0;
  const perRoutine = routines
    .filter((r) => Number(r.active) === 1)
    .map((routine) => {
      const id = Number(routine.id);
      const created = createdDay(routine);
      const relevant = periodDays.filter((d) => d >= created);
      const dCount = relevant.filter((d) => doneIndex.get(d)?.has(id)).length;
      return {
        routine,
        done: dCount,
        total: relevant.length,
        pct: relevant.length ? Math.round((dCount / relevant.length) * 100) : 0,
      };
    });

  const pastWeeks = [...reports]
    .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)))
    .slice(0, 8);

  const saveSnapshotNow = async () => {
    setSavingSnap(true);
    try {
      const targetWeek = mode === "week" ? start : mondayOf(todayLocal());
      await captureWeeklySnapshot(targetWeek);
      await qc.invalidateQueries({ queryKey: ["weekly_reports"] });
      toast({ type: "success", title: `Saved snapshot for week of ${fmtDateShort(targetWeek)}` });
    } catch (e) {
      toast({ type: "error", title: "Could not save snapshot", description: String(e) });
    } finally {
      setSavingSnap(false);
    }
  };

  const reviewTime = settings.review_time ?? "18:00";
  const [rh = 18, rm = 0] = reviewTime.split(":").map(Number);
  const reviewLabel = new Date(2020, 0, 1, rh, rm).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  const rail = (
    <>
      <RailHeader title="WEEKLY SNAPSHOTS" />

      <div className="rail-section">
        <div
          style={{
            padding: 14,
            borderRadius: 10,
            background: "var(--bg-sidebar)",
            border: "1px solid var(--border-hairline)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <strong style={{ fontSize: 13 }}>This week's snapshot</strong>
          <span className="field-hint" style={{ fontSize: 11.5, lineHeight: 1.45 }}>
            Auto-captured Sundays at {reviewLabel} with tasks, hours, and net cashflow.
          </span>
          <Button size="sm" variant="secondary" className="btn-block" disabled={savingSnap} onClick={saveSnapshotNow}>
            <Icon name="camera" size={12} /> {savingSnap ? "Saving…" : "Save snapshot now"}
          </Button>
        </div>
      </div>

      <div className="rail-section">
        <span className="eyebrow">ARCHIVE ({pastWeeks.length})</span>
        {pastWeeks.length === 0 ? (
          <div className="field-hint">No snapshots saved yet.</div>
        ) : (
          <div className="hairline-list" style={{ borderTop: 0 }}>
            {pastWeeks.map((r) => {
              let snap: { tasks?: Row[]; entries?: Row[] } = {};
              try {
                snap = JSON.parse(String(r.snapshot_json));
              } catch {
                /* ignore */
              }
              const doneTasks = (snap.tasks ?? []).filter((t) => t.status === "done").length;
              const totalTasks = (snap.tasks ?? []).length;
              const mins = (snap.entries ?? []).reduce((s, e) => s + entryMinutes(e), 0);
              const pct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setInspecting(r)}
                  style={{
                    border: 0,
                    borderBottom: "1px solid var(--border-hairline)",
                    background: "transparent",
                    padding: "9px 0",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 500 }}>
                      Week of {fmtDateShort(String(r.week_start))}
                    </div>
                    <div className="field-hint num" style={{ fontSize: 11 }}>
                      {doneTasks}/{totalTasks} tasks · {fmtHours(mins)}
                    </div>
                  </div>
                  <span className="num" style={{ fontSize: 12, fontWeight: 600, color: "var(--success)" }}>
                    {pct}%
                  </span>
                  <Icon name="chevronRight" size={11} style={{ color: "var(--text-muted)" }} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="rail-footer">
        <div className="review-note">
          <Icon name="bell" size={12} />
          <span>Weekly review · Sundays {reviewLabel}</span>
        </div>
      </div>
    </>
  );

  return (
    <PageShell rail={rail}>
      <PageHead
        title="Reports"
        subtitle={rangeLabel(mode, start, end)}
        meta={
          <>
            <span>{mode === "week" ? "Weekly review" : "Monthly review"}</span>
            <span className="meta-sep">·</span>
            <span className="num">
              {done} of {current.length} tasks done
            </span>
            <span className="meta-sep">·</span>
            <span className="num">
              {perfectDays} perfect routine {perfectDays === 1 ? "day" : "days"}
            </span>
          </>
        }
        actions={
          <>
            <SegmentedControl
              aria-label="Report period"
              value={mode}
              onValueChange={(v) => {
                setMode(v as "week" | "month");
                setOffset(0);
              }}
              options={[
                { value: "week", label: "Week" },
                { value: "month", label: "Month" },
              ]}
            />
            <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Button variant="ghost" size="sm" aria-label="Previous period" onClick={() => setOffset((o) => o - 1)}>
                <Icon name="chevronLeft" size={13} />
              </Button>
              <span className="num" style={{ fontSize: 12.5, fontWeight: 500, padding: "0 4px" }}>
                {offset === 0 ? (mode === "week" ? "This week" : "This month") : rangeLabel(mode, start, end)}
              </span>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Next period"
                disabled={offset >= 0}
                onClick={() => setOffset((o) => o + 1)}
              >
                <Icon name="chevronRight" size={13} />
              </Button>
            </div>
          </>
        }
      />

      <div className="reports-kpi-strip">
        <div className="reports-kpi-cell">
          <span className="eyebrow" style={{ color: "var(--text-muted)" }}>
            COMPLETION
          </span>
          <div className="reports-kpi-val num">{compPct}%</div>
          <span className="reports-kpi-sub num">
            {done} / {current.length} tasks
          </span>
        </div>
        <div className="reports-kpi-cell">
          <span className="eyebrow" style={{ color: "var(--text-muted)" }}>
            TIME TRACKED
          </span>
          <div className="reports-kpi-val num">{fmtHours(totalMins)}</div>
          <span className={`reports-kpi-sub num${deltaMins >= 0 ? " is-pos" : ""}`}>
            {deltaMins >= 0 ? "+" : "−"}
            {fmtHours(Math.abs(deltaMins))} vs last {mode}
          </span>
        </div>
        <div className="reports-kpi-cell">
          <span className="eyebrow" style={{ color: "var(--text-muted)" }}>
            ROUTINES
          </span>
          <div className="reports-kpi-val num">{routinePct}%</div>
          <span className="reports-kpi-sub is-pos num">
            {perfectDays} perfect {perfectDays === 1 ? "day" : "days"}
          </span>
        </div>
        <div className="reports-kpi-cell">
          <span className="eyebrow" style={{ color: "var(--text-muted)" }}>
            NET CASHFLOW
          </span>
          <div
            className="reports-kpi-val num"
            style={{ color: curIn - curOut >= 0 ? "var(--success)" : "var(--danger)" }}
          >
            <Money amount={display(curIn) - display(curOut)} hideSign />
          </div>
          <span className="reports-kpi-sub num">
            <Money amount={display(curIn)} hideSign /> in · <Money amount={display(curOut)} hideSign /> out
          </span>
        </div>
      </div>

      {/* Full-width Daily Completion Chart */}
      <div className="chart-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <span className="eyebrow">DAILY COMPLETION</span>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 12, fontSize: 11, color: "var(--text-muted)" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--success)" }} /> Done
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--bg-subtle)" }} /> Planned
            </span>
          </div>
        </div>
        <div className="chart-bars-wrap">
          {buckets.map((b) => (
            <div className="chart-col" key={b.label} title={`${b.label}: ${b.done} done / ${b.planned} planned`}>
              <div className="chart-pair">
                <span
                  className="chart-bar is-done"
                  style={{ height: `${Math.max(2, Math.round((b.done / maxBucket) * 96))}px` }}
                />
                <span
                  className="chart-bar is-plan"
                  style={{ height: `${Math.max(2, Math.round((b.planned / maxBucket) * 96))}px` }}
                />
              </div>
              <span className="chart-col-lbl num">{b.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Full-width Time by Theme — NO redundant colored dots */}
      <div className="chart-card">
        <span className="eyebrow">TIME BY THEME</span>
        {splitLabels.length === 0 ? (
          <div className="field-hint">Add themes to see your time breakdown.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {splitLabels.map((label) => {
              const row = timeByTheme.find(([k]) => k === label);
              const mins = row?.[1] ?? 0;
              const pct = totalMins ? Math.round((mins / totalMins) * 100) : 0;
              return (
                <div className="theme-split-row" key={label}>
                  <div className="theme-split-top">
                    <span className="theme-split-name">{label}</span>
                    <span className="theme-split-hrs num">{mins ? fmtHours(mins) : "0m"}</span>
                    <span className="theme-split-pct num">{pct}%</span>
                  </div>
                  <Progress value={pct} color={splitColor(label)} />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="section-block">
        <div className="section-head">
          <span className="eyebrow">ROUTINE CONSISTENCY</span>
          <span className="spacer" />
          <button type="button" className="section-link is-accent" onClick={() => navigate({ to: "/routines" })}>
            Open heatmap <Icon name="arrowRight" size={11} />
          </button>
        </div>
        {perRoutine.length === 0 ? (
          <div className="field-hint">No active non-negotiables in this period.</div>
        ) : (
          <div className="habits-grid-2">
            {perRoutine.map(({ routine, done: rDone, total: rTotal, pct: rPct }) => (
              <div className="rc-card" key={routine.id}>
                <div className="rc-card-top">
                  <span>{String(routine.title)}</span>
                  <span className="num" style={{ color: "var(--success)", fontWeight: 600 }}>
                    {rDone} / {rTotal}
                  </span>
                </div>
                <Progress value={rPct} slim color="var(--success)" success />
              </div>
            ))}
          </div>
        )}
      </div>

      {inspecting && <SnapshotModal report={inspecting} onClose={() => setInspecting(null)} />}
    </PageShell>
  );
}
