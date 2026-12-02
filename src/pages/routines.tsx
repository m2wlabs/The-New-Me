import { useMemo, useState } from "react";
import { DayVoices } from "../components/DayVoices";
import { addDays, localDayOfIso, mondayOf, todayLocal, type Row } from "../lib/api";
import {
  useRoutineLogs,
  useRoutineMut,
  useRoutines,
  useToggleRoutineLog,
} from "../lib/hooks";
import ScrollArea from "../components/ScrollArea";
import {
  Button,
  Checkbox,
  Field,
  Icon,
  Input,
  Modal,
  PageHead,
  PageShell,
  Progress,
  RailHeader,
  SegmentedControl,
  SelectField,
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

const TIME_LABELS: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  anytime: "Anytime",
};

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

function createdDay(routine: Row) {
  const raw = String(routine.created_at ?? "");
  if (!raw) return "";
  return raw.length === 10 ? raw : localDayOfIso(raw);
}

function levelFor(pct: number, done: number, total: number) {
  if (!total) return 0;
  if (pct >= 100) return 4;
  if (pct >= 67) return 3;
  if (pct >= 34) return 2;
  if (done > 0) return 1;
  return 0;
}

function monthLabel(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString(undefined, { month: "short" });
}

function fmtDay(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function RoutinesPage() {
  const { data: routines = [] } = useRoutines();
  const { data: logs = [] } = useRoutineLogs();
  const routineMut = useRoutineMut();
  const toggle = useToggleRoutineLog();
  const { toast } = useToast();

  const today = todayLocal();
  const [view, setView] = useState<"year" | "month">("year");
  const [habitId, setHabitId] = useState<number | "all">("all");
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const sorted = useMemo(
    () =>
      [...routines].sort(
        (a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || Number(a.id) - Number(b.id),
      ),
    [routines],
  );
  const activeRoutines = sorted.filter((r) => Number(r.active) === 1);
  const archivedRoutines = sorted.filter((r) => Number(r.active) !== 1);

  const logIndex = useMemo(() => {
    const map = new Map<string, Set<number>>();
    for (const log of logs) {
      const date = String(log.date ?? "");
      const set = map.get(date) ?? new Set<number>();
      set.add(Number(log.routine_id));
      map.set(date, set);
    }
    return map;
  }, [logs]);

  const isDone = (routineId: number, date: string) =>
    logIndex.get(date)?.has(routineId) ?? false;

  const routinesForDay = (date: string) =>
    sorted.filter(
      (r) =>
        createdDay(r) <= date &&
        (Number(r.active) === 1 || isDone(Number(r.id), date)),
    );

  const dayStats = (date: string) => {
    const list = routinesForDay(date);
    const done = list.filter((r) => isDone(Number(r.id), date)).length;
    return {
      total: list.length,
      done,
      pct: list.length ? Math.round((done / list.length) * 100) : 0,
    };
  };

  const todayStats = dayStats(today);
  const selectedStats = dayStats(selectedDate);

  const last30 = useMemo(() => {
    let done = 0;
    let total = 0;
    for (let i = 0; i < 30; i++) {
      const stats = dayStats(addDays(today, -i));
      done += stats.done;
      total += stats.total;
    }
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }, [today, sorted, logIndex]);

  const currentStreak = useMemo(() => {
    let streak = 0;
    let cursor = today;
    const startToday = dayStats(today);
    if (startToday.total > 0 && startToday.pct < 100) cursor = addDays(today, -1);
    for (let i = 0; i < 400; i++) {
      const stats = dayStats(cursor);
      if (stats.total === 0 || stats.pct < 100) break;
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }, [today, sorted, logIndex]);

  const bestStreak = useMemo(() => {
    let best = 0;
    let run = 0;
    for (let i = 400; i >= 0; i--) {
      const stats = dayStats(addDays(today, -i));
      if (stats.total > 0 && stats.pct === 100) {
        run++;
        best = Math.max(best, run);
      } else {
        run = 0;
      }
    }
    return best;
  }, [today, sorted, logIndex]);

  const routineStats = (routine: Row) => {
    const id = Number(routine.id);
    const created = createdDay(routine);
    let streak = 0;
    let cursor = today;
    if (!isDone(id, today)) cursor = addDays(today, -1);
    for (let i = 0; i < 400; i++) {
      if (cursor < created || !isDone(id, cursor)) break;
      streak++;
      cursor = addDays(cursor, -1);
    }
    let done = 0;
    let total = 0;
    for (let i = 0; i < 30; i++) {
      const day = addDays(today, -i);
      if (day < created) continue;
      if (Number(routine.active) !== 1 && !isDone(id, day)) continue;
      total++;
      if (isDone(id, day)) done++;
    }
    const last7 = Array.from({ length: 7 }, (_, i) => isDone(id, addDays(today, -(6 - i))));
    return { streak, done, total, pct: total ? Math.round((done / total) * 100) : 0, last7 };
  };

  const filteredHabit = habitId === "all" ? null : sorted.find((r) => Number(r.id) === habitId);

  const cellFor = (date: string) => {
    if (date > today) return { level: 0, label: "", stats: { total: 0, done: 0, pct: 0 } };
    if (filteredHabit) {
      const id = Number(filteredHabit.id);
      const created = createdDay(filteredHabit);
      const exists = date >= created && (Number(filteredHabit.active) === 1 || isDone(id, date));
      const done = isDone(id, date);
      return {
        level: exists && done ? 4 : 0,
        label: exists ? `${done ? "Done" : "Missed"} · ${fmtDay(date)}` : `${fmtDay(date)} · no habit yet`,
        stats: { total: exists ? 1 : 0, done: done ? 1 : 0, pct: exists && done ? 100 : 0 },
      };
    }
    const stats = dayStats(date);
    return {
      level: levelFor(stats.pct, stats.done, stats.total),
      label: stats.total
        ? `${fmtDay(date)} · ${stats.done}/${stats.total} (${stats.pct}%)`
        : `${fmtDay(date)} · no non-negotiables`,
      stats,
    };
  };

  const yearColumns = useMemo(() => {
    const lastMonday = mondayOf(today);
    const start = addDays(lastMonday, -51 * 7);
    return Array.from({ length: 52 }, (_, week) =>
      Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)),
    );
  }, [today]);

  const monthGrid = useMemo(() => {
    const first = `${month}-01`;
    const days: (string | null)[] = [];
    const [y, m] = month.split("-").map(Number);
    const total = new Date(y, m, 0).getDate();
    const offset = (new Date(first + "T12:00:00").getDay() + 6) % 7;
    for (let i = 0; i < offset; i++) days.push(null);
    for (let d = 1; d <= total; d++) days.push(`${month}-${String(d).padStart(2, "0")}`);
    while (days.length % 7 !== 0) days.push(null);
    return days;
  }, [month]);

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const move = async (routine: Row, delta: number) => {
    const ordered = [...activeRoutines];
    const index = ordered.findIndex((r) => Number(r.id) === Number(routine.id));
    const targetIndex = index + delta;
    const target = ordered[targetIndex];
    if (!target) return;
    const a = Number(routine.sort_order ?? index);
    const b = Number(target.sort_order ?? targetIndex);
    if (a === b) {
      ordered.splice(index, 1);
      ordered.splice(targetIndex, 0, routine);
      await Promise.all(
        ordered.map((item, idx) =>
          routineMut.update.mutateAsync({ id: Number(item.id), row: { sort_order: idx } }),
        ),
      );
      return;
    }
    await routineMut.update.mutateAsync({ id: Number(routine.id), row: { sort_order: b } });
    await routineMut.update.mutateAsync({ id: Number(target.id), row: { sort_order: a } });
  };

  const archive = async (routine: Row) => {
    await routineMut.update.mutateAsync({ id: Number(routine.id), row: { active: 0 } });
    toast({
      type: "success",
      title: `Archived "${String(routine.title)}"`,
      description: "Past check-ins stay in the heatmap.",
    });
  };

  const restore = async (routine: Row) => {
    await routineMut.update.mutateAsync({ id: Number(routine.id), row: { active: 1 } });
    toast({ type: "success", title: `Restored "${String(routine.title)}"` });
  };

  const remove = async (routine: Row) => {
    await routineMut.remove.mutateAsync(Number(routine.id));
    toast({ type: "success", title: `Deleted "${String(routine.title)}"` });
  };

  const rail = (
    <>
      <RailHeader title="DAY INSPECTOR" />

      <div className="rail-section">
        <div className="rail-section-head">
          <div>
            <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.02em" }}>
              {fmtDay(selectedDate)}
            </div>
            <div className="field-hint num">
              {selectedDate === today ? "Today · " : ""}
              {selectedStats.done} of {selectedStats.total} completed
            </div>
          </div>
          <div style={{ display: "inline-flex", gap: 4 }}>
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous day"
              onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            >
              <Icon name="chevronLeft" size={13} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Next day"
              disabled={selectedDate >= today}
              onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            >
              <Icon name="chevronRight" size={13} />
            </button>
          </div>
        </div>
        <Progress value={selectedStats.pct} success={selectedStats.total > 0 && selectedStats.pct === 100} />
      </div>

      <div className="rail-section">
        <span className="eyebrow">CHECK-INS</span>
        {routinesForDay(selectedDate).length === 0 ? (
          <div className="field-hint">No non-negotiables existed on this date.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {routinesForDay(selectedDate).map((routine) => {
              const done = isDone(Number(routine.id), selectedDate);
              return (
                <div
                  key={routine.id}
                  style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0" }}
                >
                  <Checkbox
                    checked={done}
                    label={String(routine.title)}
                    onChange={() =>
                      toggle.mutate({ routineId: Number(routine.id), date: selectedDate })
                    }
                  />
                  <span
                    style={{
                      flex: 1,
                      fontSize: 13,
                      fontWeight: 500,
                      color: done ? "var(--text-muted)" : "var(--text-primary)",
                      textDecoration: done ? "line-through" : "none",
                    }}
                  >
                    {String(routine.title)}
                  </span>
                  <span className="field-hint" style={{ fontSize: 11 }}>
                    {TIME_LABELS[String(routine.time_of_day)] ?? "Anytime"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rail-section">
        <DayVoices date={selectedDate} />
        <div className="field-hint" style={{ fontSize: 11, lineHeight: 1.4 }}>
          Stored locally on this day · excluded from JSON export
        </div>
      </div>

      <div className="rail-footer">
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
          <span style={{ color: "var(--text-muted)" }}>Best streak</span>
          <strong className="num">{bestStreak} days</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
          <span style={{ color: "var(--text-muted)" }}>30-day consistency</span>
          <strong className="num" style={{ color: "var(--success)" }}>
            {last30.pct}%
          </strong>
        </div>
      </div>
    </>
  );

  return (
    <PageShell rail={rail}>
      <PageHead
        title="Routines"
        subtitle="Daily non-negotiables & consistency"
        meta={
          <>
            <span className="num">
              {todayStats.done} / {todayStats.total} today
            </span>
            <span className="meta-sep">·</span>
            <span className="meta-streak num">{currentStreak}d streak</span>
            <span className="meta-sep">·</span>
            <span className="num">{bestStreak}d best</span>
            <span className="meta-sep">·</span>
            <span className="meta-success num">{last30.pct}% over 30d</span>
          </>
        }
        actions={
          <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
            <Icon name="plus" size={13} /> New habit
          </Button>
        }
      />

      <div className="heatmap-card">
        <div className="heatmap-controls">
          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill${habitId === "all" ? " active" : ""}`}
              onClick={() => setHabitId("all")}
            >
              All habits
            </button>
            {sorted.map((routine) => (
              <button
                key={routine.id}
                type="button"
                className={`filter-pill${habitId === Number(routine.id) ? " active" : ""}`}
                onClick={() => setHabitId(Number(routine.id))}
              >
                <span className="filter-dot" style={{ background: String(routine.color) }} />
                {String(routine.title)}
                {Number(routine.active) !== 1 && <span className="field-hint">(archived)</span>}
              </button>
            ))}
          </div>
          <SegmentedControl
            aria-label="Heatmap view"
            value={view}
            onValueChange={(v) => setView(v as "year" | "month")}
            options={[
              { value: "year", label: "Year" },
              { value: "month", label: "Month" },
            ]}
          />
        </div>

        {filteredHabit && (
          <div className="field-hint num">
            <strong>{String(filteredHabit.title)}</strong> · {routineStats(filteredHabit).streak}d
            streak · {routineStats(filteredHabit).pct}% over 30 days
          </div>
        )}

        {view === "year" ? (
          <>
            <ScrollArea className="heatmap-year-scroll" pan>
              <div style={{ minWidth: 790 }}>
                <div className="heatmap-months">
                  {yearColumns.map((week, i) => {
                    const first = week.find(Boolean) as string;
                    const prev = i > 0 ? (yearColumns[i - 1].find(Boolean) as string) : null;
                    const show = !prev || monthLabel(prev) !== monthLabel(first);
                    return (
                      <span key={i} className="heatmap-month-label">
                        {show ? monthLabel(first) : ""}
                      </span>
                    );
                  })}
                </div>
                <div className="heatmap-body">
                  <div className="heatmap-day-labels">
                    {DAY_LABELS.map((d, i) => (
                      <span key={i} className="heatmap-day-label">
                        {i % 2 === 0 ? d : ""}
                      </span>
                    ))}
                  </div>
                  <div className="heatmap-grid">
                    {yearColumns.map((week, w) =>
                      week.map((date, d) => {
                        const cell = cellFor(date);
                        const future = date > today;
                        return (
                          <button
                            key={`${w}-${d}`}
                            type="button"
                            className={`heatmap-cell level-${cell.level}${future ? " is-future" : ""}${date === selectedDate ? " is-selected" : ""}`}
                            style={{ gridColumn: w + 1, gridRow: d + 1 }}
                            title={cell.label}
                            aria-label={cell.label}
                            disabled={future}
                            onClick={() => setSelectedDate(date)}
                          />
                        );
                      }),
                    )}
                  </div>
                </div>
              </div>
            </ScrollArea>
            <div className="heatmap-foot">
              <span>Click any day to inspect check-ins and voice notes</span>
              <div className="heatmap-legend">
                <span>Less</span>
                {[0, 1, 2, 3, 4].map((level) => (
                  <span key={level} className={`heatmap-cell level-${level}`} />
                ))}
                <span>More</span>
              </div>
            </div>
          </>
        ) : (
          <div>
            <div className="heatmap-month-head">
              <Button size="sm" variant="ghost" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
                <Icon name="chevronLeft" size={14} />
              </Button>
              <strong style={{ fontSize: 13.5 }}>
                {new Date(month + "-01T12:00:00").toLocaleDateString(undefined, {
                  month: "long",
                  year: "numeric",
                })}
              </strong>
              <Button size="sm" variant="ghost" aria-label="Next month" onClick={() => shiftMonth(1)}>
                <Icon name="chevronRight" size={14} />
              </Button>
            </div>
            <div className="heatmap-month-grid">
              {DAY_LABELS.map((d, idx) => (
                <span key={idx} className="heatmap-day-label" style={{ justifyContent: "center" }}>
                  {d}
                </span>
              ))}
              {monthGrid.map((date, i) => {
                if (!date) return <span key={`blank-${i}`} />;
                const cell = cellFor(date);
                return (
                  <button
                    key={date}
                    type="button"
                    className={`heatmap-month-cell level-${cell.level}${date > today ? " is-future" : ""}${date === selectedDate ? " is-selected" : ""}`}
                    title={cell.label}
                    aria-label={cell.label}
                    disabled={date > today}
                    onClick={() => setSelectedDate(date)}
                  >
                    <span>{Number(date.slice(8))}</span>
                    <span className="heatmap-month-ratio">
                      {cell.stats.total ? `${cell.stats.done}/${cell.stats.total}` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="section-block">
        <div className="section-head">
          <span className="eyebrow">NON-NEGOTIABLES</span>
          <span className="section-count">{activeRoutines.length}</span>
          <span className="spacer" />
          {archivedRoutines.length > 0 && (
            <button
              type="button"
              className="section-link"
              onClick={() => setShowArchived((v) => !v)}
            >
              Archived ({archivedRoutines.length})
              <Icon name={showArchived ? "caretDown" : "chevronRight"} size={11} />
            </button>
          )}
        </div>

        <div className="hairline-list">
          {activeRoutines.length === 0 && (
            <div className="empty">
              <Icon name="repeat" size={20} />
              <div className="empty-title">No non-negotiables yet</div>
              <div>Add 2–4 daily habits you want to protect no matter what.</div>
            </div>
          )}

          {activeRoutines.map((routine, index) => {
            const stats = routineStats(routine);
            const doneToday = isDone(Number(routine.id), today);
            return (
              <div className="routine-row" key={routine.id}>
                <Checkbox
                  checked={doneToday}
                  label={`Toggle ${String(routine.title)} for today`}
                  onChange={() => toggle.mutate({ routineId: Number(routine.id), date: today })}
                />
                <span className="theme-dot" style={{ background: String(routine.color) }} />
                <div className="routine-copy">
                  <strong>{String(routine.title)}</strong>
                  <span className="field-hint num">
                    {TIME_LABELS[String(routine.time_of_day)] ?? "Anytime"} · {stats.streak}d streak
                  </span>
                </div>
                <div className="mini-7d" aria-label="Last 7 days">
                  {stats.last7.map((hit, idx) => (
                    <span key={idx} className={`mini-7d-dot${hit ? " is-done" : ""}`} />
                  ))}
                </div>
                <span className="routine-pct num">{stats.pct}%</span>
                <div className="routine-row-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => void move(routine, -1)}
                  >
                    <Icon name="arrowUp" size={12} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Move down"
                    disabled={index === activeRoutines.length - 1}
                    onClick={() => void move(routine, 1)}
                  >
                    <Icon name="arrowDown" size={12} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Edit"
                    onClick={() => setEditing(routine)}
                  >
                    <Icon name="edit" size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Archive"
                    onClick={() => void archive(routine)}
                  >
                    <Icon name="archive" size={13} />
                  </button>
                </div>
              </div>
            );
          })}

          {showArchived &&
            archivedRoutines.map((routine) => (
              <div className="routine-row" key={routine.id} style={{ opacity: 0.72 }}>
                <span className="theme-dot" style={{ background: String(routine.color) }} />
                <div className="routine-copy">
                  <strong>{String(routine.title)}</strong>
                  <span className="field-hint">Archived · history preserved</span>
                </div>
                <div className="routine-row-actions">
                  <Button size="sm" variant="secondary" onClick={() => void restore(routine)}>
                    Restore
                  </Button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Delete permanently"
                    onClick={() => void remove(routine)}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>
            ))}
        </div>
      </div>

      {(creating || editing) && (
        <RoutineForm
          routine={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      )}
    </PageShell>
  );
}

function RoutineForm({ routine, onClose }: { routine: Row | null; onClose: () => void }) {
  const routineMut = useRoutineMut();
  const { toast } = useToast();
  const [title, setTitle] = useState(routine ? String(routine.title) : "");
  const [timeOfDay, setTimeOfDay] = useState(
    routine ? String(routine.time_of_day ?? "anytime") : "anytime",
  );
  const [color, setColor] = useState(routine ? String(routine.color ?? SWATCHES[0]) : SWATCHES[0]);
  const [error, setError] = useState("");

  const save = async () => {
    if (!title.trim()) return setError("Give this non-negotiable a name.");
    try {
      if (routine) {
        await routineMut.update.mutateAsync({
          id: Number(routine.id),
          row: { title: title.trim(), time_of_day: timeOfDay, color },
        });
        toast({ type: "success", title: "Non-negotiable updated" });
      } else {
        await routineMut.insert.mutateAsync({
          title: title.trim(),
          time_of_day: timeOfDay,
          color,
          sort_order: Date.now(),
          active: 1,
          created_at: new Date().toISOString(),
        });
        toast({ type: "success", title: "Non-negotiable added" });
      }
      onClose();
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <Modal
      title={routine ? "Edit non-negotiable" : "New non-negotiable"}
      label="Daily routine"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {routine ? "Save changes" : "Add non-negotiable"}
          </Button>
        </>
      }
    >
      <div className="modal-stack">
        <Field label="Title">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Morning walk, Read 20 minutes…"
            autoFocus
          />
        </Field>
        <Field label="Time of day">
          <SelectField
            value={timeOfDay}
            onChange={setTimeOfDay}
            ariaLabel="Time of day"
            options={[
              { value: "morning", label: "Morning" },
              { value: "afternoon", label: "Afternoon" },
              { value: "evening", label: "Evening" },
              { value: "anytime", label: "Anytime" },
            ]}
          />
        </Field>
        <Field label="Colour">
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
        </Field>
        {error && <div className="field-error">{error}</div>}
      </div>
    </Modal>
  );
}
