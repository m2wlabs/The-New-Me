import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { addDays, localDayOfIso, mondayOf, todayLocal, type Row } from "../lib/api";
import ScrollArea from "../components/ScrollArea";
import {
  useAiDrawer,
  useDeleteTheme,
  useGoalMut,
  useGoals,
  useMoney,
  useRescheduleOverdue,
  useRoutineLogs,
  useRoutineMut,
  useRoutines,
  useSettings,
  useToggleRoutineLog,
  useTaskMut,
  useTasks,
  useThemeMut,
  useThemes,
  useTimeEntries,
} from "../lib/hooks";
import {
  Alert,
  Button,
  Checkbox,
  EditTime,
  GoalForm,
  Icon,
  Input,
  Modal,
  Money,
  PageHead,
  PageShell,
  Progress,
  QuickTask,
  RailHeader,
  SegmentedControl,
  SelectField,
  StateChip,
  TaskEdit,
  TaskRow,
  ThemeChip,
  TimeToday,
  currentMonth,
  fmtDateLong,
  fmtDateShort,
  fmtHours,
  fmtMonth,
  shiftMonth,
  taskMinutes,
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

function greetingTime(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

/* --------------------------------------------------------------- Today Page */

export function TodayPage() {
  const { data: tasks = [] } = useTasks();
  const { data: entries = [] } = useTimeEntries();
  const { data: themes = [] } = useThemes();
  const { data: goals = [] } = useGoals();
  const { data: money = [] } = useMoney();
  const { data: settings = {} } = useSettings();
  const rescheduleOverdue = useRescheduleOverdue();
  const navigate = useNavigate();

  const [editing, setEditing] = useState<Row | null>(null);
  const [editingEntry, setEditingEntry] = useState<Row | null>(null);
  const [detailGoalId, setDetailGoalId] = useState<number | null>(null);
  const [filterTheme, setFilterTheme] = useState<string>("all");
  const [search, setSearch] = useState("");

  const today = todayLocal();
  const matchesFilter = (t: Row) => {
    if (filterTheme !== "all" && String(t.theme_id) !== filterTheme) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const titleHit = String(t.title).toLowerCase().includes(q);
      const notesHit = String(t.notes ?? "").toLowerCase().includes(q);
      if (!titleHit && !notesHit) return false;
    }
    return true;
  };

  const todaysAll = tasks.filter((t) => String(t.planned_date) === today);
  const completedAll = todaysAll.filter((t) => t.status === "done");
  const overdueAll = tasks.filter((t) => String(t.planned_date) < today && t.status !== "done");

  const planned = todaysAll.filter((t) => t.status !== "done" && matchesFilter(t));
  const completed = completedAll.filter(matchesFilter);
  const overdue = overdueAll.filter(matchesFilter);

  const trackedToday = entries
    .filter((e) => {
      const d = new Date(String(e.start_utc));
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return day === today;
    })
    .reduce((s, e) => {
      const end = e.end_utc ? new Date(String(e.end_utc)).getTime() : Date.now();
      return s + Math.max(0, (end - new Date(String(e.start_utc)).getTime()) / 60000);
    }, 0);

  const donePct = todaysAll.length ? Math.round((completedAll.length / todaysAll.length) * 100) : 0;
  const remainingCount = todaysAll.length - completedAll.length;
  const tomorrowCount = tasks.filter(
    (t) => String(t.planned_date) === addDays(today, 1) && t.status !== "done",
  ).length;

  const reviewEnabled = (settings.review_enabled ?? "1") !== "0";
  const reviewTime = settings.review_time ?? "18:00";
  const [rh = 18, rm = 0] = reviewTime.split(":").map(Number);
  const reviewLabel = new Date(2020, 0, 1, rh, rm).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  const detailGoal = detailGoalId ? goals.find((g) => Number(g.id) === detailGoalId) ?? null : null;
  const openTask = (t: Row) => setEditing(t);

  const rail = (
    <>
      <RailHeader title="DAY OVERVIEW" />

      <div className="rail-section">
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span className="hero-figure num">{donePct}%</span>
          <span className="hero-caption">of today's plan done</span>
        </div>
        <Progress value={donePct} success={donePct === 100 && todaysAll.length > 0} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11.5 }}>
          <span className="num" style={{ color: "var(--text-muted)" }}>
            {completedAll.length} completed · {remainingCount} remaining
          </span>
          {overdueAll.length > 0 && (
            <span className="num" style={{ color: "var(--danger)", fontWeight: 500 }}>
              {overdueAll.length} overdue
            </span>
          )}
        </div>
      </div>

      <div className="rail-section">
        <div className="rail-section-head">
          <span className="eyebrow">ACTIVE GOALS</span>
          <button type="button" className="rail-link" onClick={() => navigate({ to: "/goals" })}>
            All <Icon name="arrowRight" size={11} />
          </button>
        </div>
        {goals.length === 0 ? (
          <div className="field-hint">No goals yet. Add one on Goals.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {goals.slice(0, 4).map((g) => {
              const linked = tasks.filter((t) => Number(t.goal_id) === Number(g.id));
              const done = linked.filter((t) => t.status === "done").length;
              const pct = linked.length ? Math.round((done / linked.length) * 100) : g.status === "done" ? 100 : 0;
              const mins = linked.reduce((s, t) => s + taskMinutes(Number(t.id), entries), 0);
              const th = themes.find((x) => Number(x.id) === Number(g.theme_id));
              const thColor = String(th?.color || "var(--accent)");
              return (
                <button
                  key={g.id}
                  type="button"
                  className="rail-goal-row"
                  onClick={() => setDetailGoalId(Number(g.id))}
                >
                  <div className="rail-goal-top">
                    <span className="theme-dot" style={{ background: thColor }} />
                    <span className="rail-goal-title">{String(g.title)}</span>
                    <span className="field-hint num">{mins ? fmtHours(mins) : "—"}</span>
                  </div>
                  <Progress value={pct} color={thColor} success={g.status === "done"} />
                  <span className="rail-goal-sub num">
                    {done} of {linked.length} tasks{g.deadline ? ` · Due ${fmtDateShort(String(g.deadline))}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <TimeToday entries={entries} tasks={tasks} onEdit={setEditingEntry} />

      <div className="rail-footer">
        <div className="tomorrow-strip">
          <Icon name="calendar" size={14} style={{ color: "var(--text-secondary)" }} />
          <div className="tomorrow-copy">
            <strong>Tomorrow</strong>
            <span className="num">
              {tomorrowCount} {tomorrowCount === 1 ? "task" : "tasks"} planned
            </span>
          </div>
          <button
            type="button"
            className="rail-link is-accent"
            onClick={() => navigate({ to: "/goals", search: { tab: "tomorrow" } })}
          >
            Plan <Icon name="arrowRight" size={11} />
          </button>
        </div>

        <div className="review-note">
          <Icon name="bell" size={12} />
          <span>
            {reviewEnabled ? `Weekly review · Sundays ${reviewLabel}` : "Weekly review off"}
          </span>
        </div>
      </div>
    </>
  );

  return (
    <PageShell rail={rail}>
      <PageHead
        title="Today"
        subtitle={fmtDateLong(today)}
        meta={
          <>
            <span className="num">
              {completedAll.length} of {todaysAll.length} done
            </span>
            <span className="meta-sep">·</span>
            <span className="num">{greetingTime(trackedToday)} tracked</span>
            {overdueAll.length > 0 && (
              <>
                <span className="meta-sep">·</span>
                <span className="meta-danger num">{overdueAll.length} overdue</span>
              </>
            )}
          </>
        }
      />

      <QuickTask plannedDate={today} />

      {(todaysAll.length > 0 || overdueAll.length > 0) && (
        <div className="filter-strip">
          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill${filterTheme === "all" ? " active" : ""}`}
              onClick={() => setFilterTheme("all")}
            >
              All
            </button>
            {themes.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`filter-pill${filterTheme === String(t.id) ? " active" : ""}`}
                onClick={() => setFilterTheme(filterTheme === String(t.id) ? "all" : String(t.id))}
              >
                <span className="filter-dot" style={{ background: String(t.color) }} />
                {String(t.name)}
              </button>
            ))}
          </div>
          <div className="filter-search">
            <Icon name="search" size={13} className="filter-search-icon" />
            <Input
              placeholder="Filter tasks…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      )}

      <DailyNonNegotiables />

      {overdue.length > 0 && (
        <div className="section-block">
          <div className="section-head is-danger">
            <span className="eyebrow">OVERDUE</span>
            <span className="section-count">{overdue.length}</span>
            <span className="spacer" />
            <button
              type="button"
              className="section-link"
              disabled={rescheduleOverdue.isPending}
              onClick={() => rescheduleOverdue.mutate(today)}
            >
              Move all to today
            </button>
          </div>
          <div className="hairline-list">
            {overdue.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                themes={themes}
                goals={goals}
                entries={entries}
                onEdit={openTask}
              />
            ))}
          </div>
        </div>
      )}

      <div className="section-block">
        <div className="section-head">
          <span className="eyebrow">PLANNED FOR TODAY</span>
          <span className="section-count">{planned.length}</span>
        </div>
        {planned.length === 0 ? (
          <div className="empty" style={{ borderTop: "1px solid var(--border-hairline)" }}>
            <Icon name="calendarPlus" size={20} />
            <div className="empty-title">
              {todaysAll.length > 0 && completedAll.length === todaysAll.length
                ? "All tasks for today are done"
                : search || filterTheme !== "all"
                  ? "No matching tasks"
                  : "Nothing planned yet"}
            </div>
            <div>
              {search || filterTheme !== "all"
                ? "Try clearing your search or theme filter."
                : "Add a task above, or plan tomorrow tonight."}
            </div>
          </div>
        ) : (
          <div className="hairline-list">
            {planned.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                themes={themes}
                goals={goals}
                entries={entries}
                onEdit={openTask}
              />
            ))}
          </div>
        )}
      </div>

      {completed.length > 0 && (
        <div className="section-block">
          <div className="section-head">
            <span className="eyebrow">COMPLETED</span>
            <span className="section-count">{completed.length}</span>
          </div>
          <div className="hairline-list">
            {completed.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                themes={themes}
                goals={goals}
                entries={entries}
                onEdit={openTask}
              />
            ))}
          </div>
        </div>
      )}

      {editing && <TaskEdit task={editing} onClose={() => setEditing(null)} />}
      {editingEntry && <EditTime entry={editingEntry} onClose={() => setEditingEntry(null)} />}
      {detailGoal && (
        <GoalDetail
          goal={detailGoal}
          tasks={tasks}
          entries={entries}
          themes={themes}
          money={money}
          onClose={() => setDetailGoalId(null)}
          onEditTask={setEditing}
        />
      )}
    </PageShell>
  );
}

/* ------------------------------------------------- Daily non-negotiables */

function DailyNonNegotiables() {
  const { data: routines = [] } = useRoutines();
  const { data: logs = [] } = useRoutineLogs();
  const toggle = useToggleRoutineLog();
  const routineMut = useRoutineMut();
  const navigate = useNavigate();
  const today = todayLocal();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [timeOfDay, setTimeOfDay] = useState("anytime");
  const [error, setError] = useState("");

  const ordered = [...routines]
    .filter((r) => Number(r.active) === 1)
    .sort(
      (a, b) =>
        Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || Number(a.id) - Number(b.id),
    );
  const doneIds = new Set(logs.filter((l) => l.date === today).map((l) => Number(l.routine_id)));
  const done = ordered.filter((r) => doneIds.has(Number(r.id))).length;
  const pct = ordered.length ? Math.round((done / ordered.length) * 100) : 0;

  const streak = (() => {
    const byDate = new Map<string, Set<number>>();
    for (const log of logs) {
      const day = String(log.date ?? "");
      const set = byDate.get(day) ?? new Set<number>();
      set.add(Number(log.routine_id));
      byDate.set(day, set);
    }
    let run = 0;
    let cursor = today;
    const todaySet = byDate.get(today) ?? new Set<number>();
    const createdDay = (r: Row) => {
      const raw = String(r.created_at ?? "");
      if (!raw) return "";
      return raw.length === 10 ? raw : localDayOfIso(raw);
    };
    const todayActive = ordered.filter((r) => createdDay(r) <= today);
    if (todayActive.length && todayActive.some((r) => !todaySet.has(Number(r.id)))) {
      cursor = addDays(today, -1);
    }
    for (let i = 0; i < 400; i++) {
      const set = byDate.get(cursor) ?? new Set<number>();
      const active = ordered.filter((r) => createdDay(r) <= cursor);
      if (!active.length || active.some((r) => !set.has(Number(r.id)))) break;
      run++;
      cursor = addDays(cursor, -1);
    }
    return run;
  })();

  const add = async () => {
    if (!title.trim()) return setError("Give this non-negotiable a name.");
    try {
      await routineMut.insert.mutateAsync({
        title: title.trim(),
        time_of_day: timeOfDay,
        color: "#D95D39",
        sort_order: Date.now(),
        active: 1,
        created_at: new Date().toISOString(),
      });
      setTitle("");
      setAdding(false);
      setError("");
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="section-block">
      <div className="section-head">
        <span className="eyebrow">DAILY NON-NEGOTIABLES</span>
        <span className="section-count">
          {done} / {ordered.length}
        </span>
        {streak > 0 && (
          <span className="streak-badge num">
            <Icon name="flame" size={11} weight="fill" /> {streak}d streak
          </span>
        )}
        <span className="spacer" />
        <button type="button" className="section-link" onClick={() => setAdding(true)}>
          <Icon name="plus" size={12} /> Add
        </button>
        <button type="button" className="section-link" onClick={() => navigate({ to: "/routines" })}>
          Heatmap <Icon name="arrowRight" size={12} />
        </button>
      </div>

      <Progress value={pct} slim success={pct === 100 && ordered.length > 0} />

      {ordered.length === 0 ? (
        <div className="field-hint">
          Add the 2–4 daily habits you want to protect no matter what.
        </div>
      ) : (
        <div className="habits-grid-2">
          {ordered.map((routine) => {
            const isDone = doneIds.has(Number(routine.id));
            return (
              <div
                key={routine.id}
                role="button"
                tabIndex={0}
                className={`habit-pill-card${isDone ? " is-done" : ""}`}
                onClick={() => toggle.mutate({ routineId: Number(routine.id), date: today })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggle.mutate({ routineId: Number(routine.id), date: today });
                  }
                }}
              >
                <Checkbox
                  checked={isDone}
                  onChange={() => toggle.mutate({ routineId: Number(routine.id), date: today })}
                  label={String(routine.title)}
                />
                <span
                  className="theme-dot"
                  style={{ background: String(routine.color), opacity: isDone ? 0.45 : 1 }}
                />
                <span className={`habit-pill-title${isDone ? " is-done" : ""}`}>
                  {String(routine.title)}
                </span>
                {String(routine.time_of_day ?? "anytime") !== "anytime" && (
                  <span className="habit-pill-time">
                    {String(routine.time_of_day).charAt(0).toUpperCase() +
                      String(routine.time_of_day).slice(1)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {adding && (
        <Modal
          title="New non-negotiable"
          label="Daily routine"
          onClose={() => setAdding(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => void add()}>
                Add
              </Button>
            </>
          }
        >
          <div className="modal-stack">
            <div className="field">
              <span className="field-label">Title</span>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Morning walk, Read 20 minutes…"
                autoFocus
              />
            </div>
            <div className="field">
              <span className="field-label">Time of day</span>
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
            </div>
            {error && <div className="field-error">{error}</div>}
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------- Goals */

export function GoalDetail({
  goal,
  tasks,
  entries,
  themes,
  money,
  onClose,
  onEditTask,
}: {
  goal: Row;
  tasks: Row[];
  entries: Row[];
  themes: Row[];
  money: Row[];
  onClose: () => void;
  onEditTask: (task: Row) => void;
}) {
  const goalMut = useGoalMut();
  const taskMut = useTaskMut();
  const { openAi } = useAiDrawer();
  const { toast } = useToast();
  const [editingGoal, setEditingGoal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const linked = tasks.filter((t) => Number(t.goal_id) === Number(goal.id));
  const done = linked.filter((t) => t.status === "done").length;
  const mins = linked.reduce((s, t) => s + taskMinutes(Number(t.id), entries), 0);
  const out = money
    .filter(
      (e) =>
        e.direction === "out" &&
        (Number(e.goal_id) === Number(goal.id) ||
          (e.task_id && linked.some((t) => Number(t.id) === Number(e.task_id)))),
    )
    .reduce((s, e) => s + Number(e.amount_minor), 0);
  const inn = money
    .filter((e) => e.direction === "in" && Number(e.goal_id) === Number(goal.id))
    .reduce((s, e) => s + Number(e.amount_minor), 0);
  const isDone = goal.status === "done";
  const pct = linked.length ? Math.round((done / linked.length) * 100) : isDone ? 100 : 0;

  if (editingGoal) {
    return <GoalForm goal={goal} onClose={() => setEditingGoal(false)} />;
  }

  const toggleGoalStatus = async () => {
    const next = isDone ? "active" : "done";
    await goalMut.update.mutateAsync({ id: Number(goal.id), row: { status: next } });
    toast({ type: "success", title: next === "done" ? "Goal marked completed" : "Goal reopened" });
  };

  const deleteGoal = async () => {
    await goalMut.remove.mutateAsync(Number(goal.id));
    toast({ type: "success", title: "Goal deleted" });
    onClose();
  };

  return (
    <Modal
      title={String(goal.title)}
      label="Goal"
      onClose={onClose}
      footer={
        <>
          <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" size={14} /> Delete
          </Button>
          <span className="spacer" />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              onClose();
              openAi({
                prompt: `Break down my goal "${String(goal.title)}" (id: ${goal.id}, horizon: ${String(goal.horizon)}${goal.deadline ? `, deadline: ${String(goal.deadline)}` : ""}) into 4 to 6 concrete, scheduled tasks starting from today.`,
                extraContext: `Goal notes: ${String(goal.notes ?? "")}`,
                autoSend: true,
              });
            }}
          >
            <Icon name="sparkles" size={14} /> Break down with AI
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setEditingGoal(true)}>
            <Icon name="edit" size={14} /> Edit
          </Button>
          <Button variant="primary" size="sm" onClick={toggleGoalStatus}>
            <Icon name="check" size={14} /> {isDone ? "Reopen" : "Complete"}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <ThemeChip themeId={goal.theme_id as number | null} themes={themes} />
        <span className="field-hint" style={{ textTransform: "capitalize" }}>
          · {String(goal.horizon)}
        </span>
        {goal.deadline && (
          <span className="field-hint num">· Due {fmtDateShort(String(goal.deadline))}</span>
        )}
        <span className="spacer" />
        <StateChip status={isDone ? "done" : "active"} label={isDone ? "Completed" : "In progress"} />
      </div>

      {goal.notes && String(goal.notes).trim() && (
        <div className="field-hint" style={{ color: "var(--text-secondary)", lineHeight: 1.5 }}>
          {String(goal.notes)}
        </div>
      )}

      <div style={{ display: "flex", gap: 20, fontSize: 13, flexWrap: "wrap" }}>
        <span className="num">
          <strong>
            {done}/{linked.length}
          </strong>{" "}
          tasks done
        </span>
        <span className="num">
          <strong>{mins ? fmtHours(mins) : "0m"}</strong> tracked
        </span>
        <span>
          <Money minor={inn} /> in · <Money minor={out} /> out
        </span>
      </div>

      <Progress value={pct} success={isDone} />

      <div>
        <div className="field-label" style={{ marginBottom: 8 }}>
          Add a task to this goal
        </div>
        <QuickTask compact defaultGoalId={String(goal.id)} plannedDate={todayLocal()} />
      </div>

      <div>
        <div className="field-label" style={{ marginBottom: 6 }}>
          Linked tasks ({linked.length})
        </div>
        {linked.length === 0 && (
          <div className="field-hint">No tasks linked yet. Add one above or ask TNM AI.</div>
        )}
        {linked.map((t) => {
          const tDone = t.status === "done";
          return (
            <div className="snapshot" key={t.id}>
              <Checkbox
                checked={tDone}
                label={tDone ? "Mark not done" : "Mark done"}
                onChange={() =>
                  taskMut.update.mutate({
                    id: Number(t.id),
                    row: { status: tDone ? "planned" : "done" },
                  })
                }
              />
              <button
                type="button"
                className="item-main"
                onClick={() => {
                  onClose();
                  onEditTask(t);
                }}
              >
                <span className={`meta${tDone ? " done-text" : ""}`}>
                  {String(t.title)} · {fmtDateShort(String(t.planned_date))}
                </span>
              </button>
              <StateChip status={String(t.status)} />
            </div>
          );
        })}
      </div>

      {confirmDelete && (
        <Alert
          type="warning"
          title="Delete this goal?"
          description="Linked tasks and money entries stay intact, just unlinked from this goal."
          actions={
            <>
              <Button size="sm" variant="danger" onClick={deleteGoal}>
                Delete goal
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                Keep it
              </Button>
            </>
          }
        />
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------ Theme Manager */

function ThemeManager() {
  const { data: themes = [] } = useThemes();
  const { data: tasks = [] } = useTasks();
  const { data: goals = [] } = useGoals();
  const mut = useThemeMut();
  const deleteTheme = useDeleteTheme();
  const { toast } = useToast();

  const [openAdd, setOpenAdd] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(SWATCHES[0]);
  const [editing, setEditing] = useState<Row | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(SWATCHES[0]);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [reassignId, setReassignId] = useState("");

  const startEdit = (t: Row) => {
    setDeleting(null);
    setOpenAdd(false);
    setEditing(t);
    setEditName(String(t.name));
    setEditColor(String(t.color || SWATCHES[0]));
  };

  const requestDelete = (t: Row) => {
    setEditing(null);
    const id = Number(t.id);
    const usedByTasks = tasks.filter((x) => Number(x.theme_id) === id).length;
    const usedByGoals = goals.filter((x) => Number(x.theme_id) === id).length;
    if (usedByTasks === 0 && usedByGoals === 0) {
      deleteTheme.mutate({ id, reassignToId: null });
      return;
    }
    const others = themes.filter((x) => Number(x.id) !== id);
    setDeleting(t);
    setReassignId(others[0] ? String(others[0].id) : "");
  };

  const addTheme = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    await mut.insert.mutateAsync({ name: trimmed, color });
    toast({ type: "success", title: `Added theme "${trimmed}"` });
    setName("");
    setOpenAdd(false);
  };

  const saveEdit = async () => {
    const trimmed = editName.trim();
    if (!editing || !trimmed) return;
    await mut.update.mutateAsync({
      id: Number(editing.id),
      row: { name: trimmed, color: editColor },
    });
    toast({ type: "success", title: "Theme updated" });
    setEditing(null);
  };

  const confirmDeleteTheme = async () => {
    if (!deleting) return;
    await deleteTheme.mutateAsync({
      id: Number(deleting.id),
      reassignToId: reassignId ? Number(reassignId) : null,
    });
    setDeleting(null);
  };

  const othersForDelete = deleting
    ? themes.filter((t) => Number(t.id) !== Number(deleting.id))
    : [];

  return (
    <div className="section-block">
      <div className="section-head">
        <span className="eyebrow">THEMES</span>
        <span className="section-count">{themes.length}</span>
        <span className="spacer" />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setEditing(null);
            setDeleting(null);
            setOpenAdd((o) => !o);
          }}
        >
          <Icon name="plus" size={12} /> Add theme
        </Button>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
        {themes.map((t) => (
          <span key={t.id} className="theme-pill-group">
            <ThemeChip themeId={Number(t.id)} themes={themes} />
            <button
              type="button"
              className="icon-btn"
              aria-label={`Edit ${String(t.name)}`}
              onClick={() => startEdit(t)}
            >
              <Icon name="edit" size={12} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Delete ${String(t.name)}`}
              onClick={() => requestDelete(t)}
            >
              <Icon name="x" size={12} />
            </button>
          </span>
        ))}
        {themes.length === 0 && (
          <span className="field-hint">Every task needs a theme. Add one to start planning.</span>
        )}
      </div>

      {openAdd && (
        <form
          className="theme-editor-row"
          onSubmit={(e) => {
            e.preventDefault();
            void addTheme();
          }}
        >
          <div style={{ width: 200 }}>
            <Input placeholder="Theme name" value={name} onChange={(e) => setName(e.target.value)} />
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
          <Button size="sm" variant="primary" type="submit" disabled={!name.trim() || mut.insert.isPending}>
            Add
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpenAdd(false)}>
            Cancel
          </Button>
        </form>
      )}

      {editing && (
        <form
          className="theme-editor-row"
          onSubmit={(e) => {
            e.preventDefault();
            void saveEdit();
          }}
        >
          <span className="field-label">Edit:</span>
          <div style={{ width: 180 }}>
            <Input
              placeholder="Theme name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          <div className="swatch-row">
            {SWATCHES.map((s) => (
              <button
                type="button"
                key={s}
                className={`swatch${s === editColor ? " active" : ""}`}
                style={{ background: s }}
                aria-label={`Colour ${s}`}
                onClick={() => setEditColor(s)}
              />
            ))}
          </div>
          <Button size="sm" variant="primary" type="submit" disabled={!editName.trim() || mut.update.isPending}>
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
            Cancel
          </Button>
        </form>
      )}

      {deleting && (
        <div style={{ marginTop: 10 }}>
          <Alert
            type="warning"
            title={`Reassign items before deleting "${String(deleting.name)}"`}
            description={
              othersForDelete.length > 0
                ? "Existing tasks and goals using this theme will move to the replacement theme below."
                : "Add another theme first so existing tasks and goals have a theme to move to."
            }
            actions={
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {othersForDelete.length > 0 && (
                  <div style={{ width: 180 }}>
                    <SelectField
                      value={reassignId}
                      onChange={setReassignId}
                      ariaLabel="Replacement theme"
                      options={othersForDelete.map((t) => ({
                        value: String(t.id),
                        label: String(t.name),
                      }))}
                    />
                  </div>
                )}
                <Button size="sm" variant="danger" disabled={!reassignId} onClick={confirmDeleteTheme}>
                  Reassign & delete
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDeleting(null)}>
                  Cancel
                </Button>
              </div>
            }
          />
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- Goals Page */

const WEEKDAYS_MON = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function GoalsPage({ tab }: { tab?: string }) {
  const { data: goals = [] } = useGoals();
  const { data: tasks = [] } = useTasks();
  const { data: themes = [] } = useThemes();
  const { data: entries = [] } = useTimeEntries();
  const { data: money = [] } = useMoney();
  const taskMut = useTaskMut();
  const goalMut = useGoalMut();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [showGoal, setShowGoal] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [selectedGoalId, setSelectedGoalId] = useState<number | null>(null);
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);
  const [active, setActive] = useState(tab ?? "goals");
  const [filterTheme, setFilterTheme] = useState("all");
  const [search, setSearch] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [calMonth, setCalMonth] = useState(currentMonth());
  const [monthMode, setMonthMode] = useState<"calendar" | "agenda">("calendar");
  const [yearFilter, setYearFilter] = useState<"all" | "active" | "done">("all");
  const tomorrowInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (tab && ["goals", "tomorrow", "week", "month", "year", "themes"].includes(tab)) {
      setActive(tab);
    }
  }, [tab]);

  useEffect(() => {
    if (!selectedGoalId && goals.length > 0) {
      setSelectedGoalId(Number(goals[0].id));
    }
  }, [goals, selectedGoalId]);

  const switchTab = (next: string) => {
    setActive(next);
    navigate({ to: "/goals", search: { tab: next }, replace: true });
  };

  const today = todayLocal();
  const tomorrow = addDays(today, 1);
  const detail = detailId ? goals.find((g) => Number(g.id) === detailId) ?? null : null;
  const inspectedGoal =
    (selectedGoalId ? goals.find((g) => Number(g.id) === selectedGoalId) : null) ?? goals[0] ?? null;

  const activeGoalsCount = goals.filter((g) => g.status !== "done").length;
  const doneGoalsCount = goals.filter((g) => g.status === "done").length;
  const linkedTasksTotal = tasks.filter((t) => t.goal_id != null).length;

  const filteredGoals = goals.filter((g) => {
    if (filterTheme !== "all" && String(g.theme_id) !== filterTheme) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (
        !String(g.title).toLowerCase().includes(q) &&
        !String(g.notes ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const dated = (from: string, to: string) =>
    tasks.filter((t) => String(t.planned_date) >= from && String(t.planned_date) <= to);

  const weekStart = addDays(mondayOf(today), weekOffset * 7);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const GroupedTasks = ({ list }: { list: Row[] }) => {
    const groups = [
      ...goals.map((g) => ({
        goal: g,
        items: list.filter((t) => Number(t.goal_id) === Number(g.id)),
      })),
      {
        goal: null,
        items: list.filter(
          (t) => !t.goal_id || !goals.some((g) => Number(g.id) === Number(t.goal_id)),
        ),
      },
    ].filter((g) => g.items.length > 0);
    if (!groups.length) {
      return (
        <div className="empty">
          <Icon name="calendarPlus" size={20} />
          <div className="empty-title">Nothing planned</div>
          <div>Plan the night before so tomorrow starts smoothly.</div>
        </div>
      );
    }
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {groups.map(({ goal, items }) => (
          <div key={goal ? String(goal.id) : "unaligned"} className="section-block">
            <div className="section-head">
              {goal ? (
                <>
                  <span className="eyebrow">{String(goal.title)}</span>
                  <ThemeChip themeId={goal.theme_id as number | null} themes={themes} />
                </>
              ) : (
                <span className="eyebrow">UNALIGNED</span>
              )}
              <span className="spacer" />
              <span className="section-count">{items.length}</span>
            </div>
            <div className="hairline-list">
              {items.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  themes={themes}
                  goals={goals}
                  entries={entries}
                  onEdit={setEditing}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderWeek = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <strong className="num" style={{ fontSize: 15 }}>
            {fmtDateShort(weekDays[0])} – {fmtDateShort(weekDays[6])}
          </strong>
          <span className="field-hint" style={{ marginLeft: 10 }}>
            Click + on any day to add a task
          </span>
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <Button variant="ghost" size="sm" aria-label="Previous week" onClick={() => setWeekOffset((w) => w - 1)}>
            <Icon name="chevronLeft" size={14} />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setWeekOffset(0)}>
            This week
          </Button>
          <Button variant="ghost" size="sm" aria-label="Next week" onClick={() => setWeekOffset((w) => w + 1)}>
            <Icon name="chevronRight" size={14} />
          </Button>
        </div>
      </div>

      <ScrollArea pan>
        <div className="week-grid">
          {weekDays.map((d, idx) => {
            const list = tasks.filter((t) => String(t.planned_date) === d);
            const isToday = d === today;
            return (
              <div className={`day-col${isToday ? " is-today" : ""}`} key={d}>
                <div className="day-head">
                  <span>
                    <strong>{WEEKDAYS_MON[idx]}</strong>{" "}
                    <span className="field-hint num">{fmtDateShort(d)}</span>
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Add task on ${d}`}
                    onClick={() => setQuickAddDate(d)}
                  >
                    <Icon name="plus" size={13} />
                  </button>
                </div>
                <div className="day-tasks">
                  {list.length === 0 && <div className="field-hint">Empty</div>}
                  {list.map((t) => {
                    const done = t.status === "done";
                    return (
                      <div key={t.id} className="day-task">
                        <Checkbox
                          checked={done}
                          label={done ? "Mark not done" : "Mark done"}
                          onChange={() =>
                            taskMut.update.mutate({
                              id: Number(t.id),
                              row: { status: done ? "planned" : "done" },
                            })
                          }
                        />
                        <button
                          type="button"
                          className="day-task-btn"
                          onClick={() => setEditing(t)}
                        >
                          <span className={done ? "done-text" : undefined}>{String(t.title)}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );

  const renderMonth = () => {
    const [y, m] = calMonth.split("-").map(Number);
    const firstOfMonth = `${calMonth}-01`;
    const gridStart = mondayOf(firstOfMonth);
    const lastDayNum = new Date(y, m, 0).getDate();
    const lastOfMonth = `${calMonth}-${String(lastDayNum).padStart(2, "0")}`;
    const totalCells = (() => {
      const startDate = new Date(gridStart + "T12:00:00");
      const endDate = new Date(lastOfMonth + "T12:00:00");
      const diff = Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;
      return Math.ceil(diff / 7) * 7;
    })();
    const cells = Array.from({ length: totalCells }, (_, i) => addDays(gridStart, i));
    const agendaDays = Array.from({ length: lastDayNum }, (_, i) =>
      `${calMonth}-${String(i + 1).padStart(2, "0")}`,
    ).filter((d) => tasks.some((t) => String(t.planned_date) === d));

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 15 }}>{fmtMonth(firstOfMonth)}</strong>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <SegmentedControl
              aria-label="Month layout"
              value={monthMode}
              onValueChange={(v) => setMonthMode(v as "calendar" | "agenda")}
              options={[
                { value: "calendar", label: "Calendar" },
                { value: "agenda", label: "Agenda" },
              ]}
            />
            <Button variant="ghost" size="sm" aria-label="Previous month" onClick={() => setCalMonth(shiftMonth(calMonth, -1))}>
              <Icon name="chevronLeft" size={14} />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setCalMonth(currentMonth())}>
              Today
            </Button>
            <Button variant="ghost" size="sm" aria-label="Next month" onClick={() => setCalMonth(shiftMonth(calMonth, 1))}>
              <Icon name="chevronRight" size={14} />
            </Button>
          </div>
        </div>

        {monthMode === "calendar" ? (
          <div className="cal-grid">
            {WEEKDAYS_MON.map((w) => (
              <div className="cal-weekday" key={w}>
                {w}
              </div>
            ))}
            {cells.map((d) => {
              const inMonth = d.startsWith(calMonth);
              const isToday = d === today;
              const dayTasks = tasks.filter((t) => String(t.planned_date) === d);
              return (
                <div
                  key={d}
                  className={`cal-cell${inMonth ? "" : " is-out"}${isToday ? " is-today" : ""}`}
                >
                  <div className="cal-cell-head">
                    <span className="num">{Number(d.slice(8, 10))}</span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Add task on ${d}`}
                      onClick={() => setQuickAddDate(d)}
                    >
                      <Icon name="plus" size={11} />
                    </button>
                  </div>
                  <div className="cal-tasks">
                    {dayTasks.slice(0, 3).map((t) => {
                      const th = themes.find((x) => Number(x.id) === Number(t.theme_id));
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`cal-task-pill${t.status === "done" ? " is-done" : ""}`}
                          onClick={() => setEditing(t)}
                        >
                          <span
                            className="theme-dot"
                            style={{ background: String(th?.color || "var(--accent)") }}
                          />
                          <span>{String(t.title)}</span>
                        </button>
                      );
                    })}
                    {dayTasks.length > 3 && (
                      <span className="field-hint num">+{dayTasks.length - 3}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <GroupedTasks list={agendaDays.flatMap((d) => tasks.filter((t) => String(t.planned_date) === d))} />
        )}
      </div>
    );
  };

  const filteredYearGoals = goals.filter((g) => {
    if (yearFilter === "active") return g.status !== "done";
    if (yearFilter === "done") return g.status === "done";
    return true;
  });

  const rail = (() => {
    if (!inspectedGoal) {
      return (
        <>
          <RailHeader title="GOAL INSPECTOR" />
          <div className="field-hint">Create a goal to inspect progress and linked tasks here.</div>
        </>
      );
    }
    const linked = tasks.filter((t) => Number(t.goal_id) === Number(inspectedGoal.id));
    const done = linked.filter((t) => t.status === "done").length;
    const pct = linked.length
      ? Math.round((done / linked.length) * 100)
      : inspectedGoal.status === "done"
        ? 100
        : 0;
    const mins = linked.reduce((s, t) => s + taskMinutes(Number(t.id), entries), 0);
    const spent = money
      .filter(
        (e) =>
          e.direction === "out" &&
          (Number(e.goal_id) === Number(inspectedGoal.id) ||
            (e.task_id && linked.some((t) => Number(t.id) === Number(e.task_id)))),
      )
      .reduce((s, e) => s + Number(e.amount_minor), 0);
    const th = themes.find((x) => Number(x.id) === Number(inspectedGoal.theme_id));
    const thColor = String(th?.color || "var(--accent)");
    const isDone = inspectedGoal.status === "done";

    return (
      <>
        <RailHeader title="GOAL INSPECTOR" />

        <div className="rail-section">
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span className="theme-dot" style={{ background: thColor }} />
            <span className="field-hint" style={{ textTransform: "capitalize" }}>
              {th ? String(th.name) : "Unaligned"} · {String(inspectedGoal.horizon)}
              {inspectedGoal.deadline ? ` · Due ${fmtDateShort(String(inspectedGoal.deadline))}` : ""}
            </span>
          </div>
          <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: "-0.02em" }}>
            {String(inspectedGoal.title)}
          </div>
          <Progress value={pct} color={thColor} success={isDone} />

          <div className="gi-metrics">
            <div className="gi-metric">
              <span>Tasks</span>
              <strong className="num">
                {done} / {linked.length}
              </strong>
            </div>
            <div className="gi-metric">
              <span>Tracked</span>
              <strong className="num">{mins ? fmtHours(mins) : "0m"}</strong>
            </div>
            <div className="gi-metric">
              <span>Spent</span>
              <strong>{spent ? <Money minor={spent} hideSign /> : "—"}</strong>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, paddingTop: 4 }}>
            <Button size="sm" variant="secondary" className="grow" onClick={() => setDetailId(Number(inspectedGoal.id))}>
              <Icon name="edit" size={12} /> Edit
            </Button>
            <Button
              size="sm"
              variant="primary"
              className="grow"
              onClick={async () => {
                const next = isDone ? "active" : "done";
                await goalMut.update.mutateAsync({ id: Number(inspectedGoal.id), row: { status: next } });
                toast({ type: "success", title: next === "done" ? "Goal completed" : "Goal reopened" });
              }}
            >
              <Icon name="check" size={12} /> {isDone ? "Reopen" : "Complete"}
            </Button>
          </div>
        </div>

        <div className="rail-section">
          <span className="eyebrow">LINKED TASKS ({linked.length})</span>
          <QuickTask compact defaultGoalId={String(inspectedGoal.id)} plannedDate={today} />
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {linked.slice(0, 6).map((t) => {
              const tDone = t.status === "done";
              return (
                <div
                  key={t.id}
                  style={{ display: "flex", alignItems: "center", gap: 9, padding: "4px 0" }}
                >
                  <Checkbox
                    checked={tDone}
                    label={String(t.title)}
                    onChange={() =>
                      taskMut.update.mutate({
                        id: Number(t.id),
                        row: { status: tDone ? "planned" : "done" },
                      })
                    }
                  />
                  <button
                    type="button"
                    className="item-main"
                    onClick={() => setEditing(t)}
                    style={{ flex: 1 }}
                  >
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: tDone ? "var(--text-muted)" : "var(--text-primary)",
                        textDecoration: tDone ? "line-through" : "none",
                      }}
                    >
                      {String(t.title)}
                    </span>
                  </button>
                  <span className="field-hint num" style={{ fontSize: 10.5 }}>
                    {String(t.planned_date) === today ? "Today" : fmtDateShort(String(t.planned_date))}
                  </span>
                </div>
              );
            })}
            {linked.length === 0 && <div className="field-hint">No linked tasks yet.</div>}
          </div>
        </div>

        <div className="rail-footer">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
            <span style={{ color: "var(--text-muted)" }}>{themes.length} active themes</span>
            <button type="button" className="rail-link is-accent" onClick={() => switchTab("themes")}>
              Manage <Icon name="arrowRight" size={11} />
            </button>
          </div>
        </div>
      </>
    );
  })();

  return (
    <PageShell rail={rail}>
      <PageHead
        title="Goals"
        subtitle="Horizons, milestones & linked work"
        meta={
          <>
            <span className="num">{activeGoalsCount} active</span>
            <span className="meta-sep">·</span>
            <span className="meta-success num">{doneGoalsCount} completed</span>
            <span className="meta-sep">·</span>
            <span className="num">{linkedTasksTotal} linked tasks</span>
          </>
        }
        actions={
          <Button variant="primary" size="sm" onClick={() => setShowGoal(true)}>
            <Icon name="plus" size={13} /> New goal
          </Button>
        }
      />

      <div className="tnm-tab-list" role="tablist" aria-label="Planning horizon">
        {[
          ["goals", "Goals"],
          ["tomorrow", "Tomorrow"],
          ["week", "Week"],
          ["month", "Month"],
          ["year", "Year"],
          ["themes", "Themes"],
        ].map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active === id}
            className={`tnm-tab${active === id ? " is-active" : ""}`}
            onClick={() => switchTab(id)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {active === "goals" && (
        <>
          <div className="filter-strip">
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill${filterTheme === "all" ? " active" : ""}`}
                onClick={() => setFilterTheme("all")}
              >
                All
              </button>
              {themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`filter-pill${filterTheme === String(t.id) ? " active" : ""}`}
                  onClick={() => setFilterTheme(filterTheme === String(t.id) ? "all" : String(t.id))}
                >
                  <span className="filter-dot" style={{ background: String(t.color) }} />
                  {String(t.name)}
                </button>
              ))}
            </div>
            <div className="filter-search">
              <Icon name="search" size={13} className="filter-search-icon" />
              <Input
                placeholder="Filter goals…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {filteredGoals.length === 0 ? (
            <div className="empty">
              <Icon name="target" size={22} />
              <div className="empty-title">No goals yet</div>
              <div>Add a goal to anchor your weekly and daily plans.</div>
              <Button size="sm" variant="primary" onClick={() => setShowGoal(true)}>
                <Icon name="plus" size={13} /> New goal
              </Button>
            </div>
          ) : (
            <div className="goals-grid-2">
              {filteredGoals.map((g) => {
                const linked = tasks.filter((t) => Number(t.goal_id) === Number(g.id));
                const done = linked.filter((t) => t.status === "done").length;
                const pct = linked.length
                  ? Math.round((done / linked.length) * 100)
                  : g.status === "done"
                    ? 100
                    : 0;
                const mins = linked.reduce((s, t) => s + taskMinutes(Number(t.id), entries), 0);
                const spent = money
                  .filter(
                    (e) =>
                      e.direction === "out" &&
                      (Number(e.goal_id) === Number(g.id) ||
                        (e.task_id && linked.some((t) => Number(t.id) === Number(e.task_id)))),
                  )
                  .reduce((s, e) => s + Number(e.amount_minor), 0);
                const th = themes.find((x) => Number(x.id) === Number(g.theme_id));
                const thColor = String(th?.color || "var(--accent)");
                const completed = g.status === "done";
                const isSelected = inspectedGoal && Number(inspectedGoal.id) === Number(g.id);

                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`goal-card${isSelected ? " is-selected" : ""}`}
                    onClick={() => setSelectedGoalId(Number(g.id))}
                    onDoubleClick={() => setDetailId(Number(g.id))}
                  >
                    <div className="goal-card-top">
                      <span className="theme-inline">
                        <span className="theme-dot" style={{ background: thColor }} />
                        <span style={{ textTransform: "capitalize" }}>
                          {th ? String(th.name) : "Unaligned"} · {String(g.horizon)}
                        </span>
                      </span>
                      {completed ? (
                        <span className="chip chip-green">
                          <Icon name="check" size={10} weight="bold" /> Done
                        </span>
                      ) : (
                        <span className="field-hint num" style={{ fontSize: 11.5 }}>
                          {g.deadline ? `Due ${fmtDateShort(String(g.deadline))}` : "No deadline"}
                        </span>
                      )}
                    </div>

                    <div className="goal-card-title">{String(g.title)}</div>
                    {g.notes && String(g.notes).trim() && (
                      <div className="goal-card-notes">{String(g.notes)}</div>
                    )}

                    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: "auto" }}>
                      <Progress value={pct} color={thColor} success={completed} />
                      <div className="goal-card-meta">
                        <span className="num">
                          {done} / {linked.length} tasks
                        </span>
                        <span className="num" style={{ color: completed ? "var(--success)" : "var(--text-primary)", fontWeight: 600 }}>
                          {pct}%
                        </span>
                      </div>
                    </div>

                    <div className="goal-card-foot">
                      <span className="num">
                        <Icon name="clock" size={12} /> {mins ? fmtHours(mins) : "—"}
                      </span>
                      <span className="num">
                        <Icon name="wallet" size={12} /> {spent ? <Money minor={spent} hideSign /> : "—"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {active === "tomorrow" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div>
              <strong style={{ fontSize: 15 }}>
                {fmtDateLong(tomorrow).replace(/, \d{4}$/, "")}
              </strong>
              <span className="field-hint" style={{ marginLeft: 10 }}>
                Plan tonight — tasks land on Tomorrow automatically
              </span>
            </div>
          </div>
          <QuickTask plannedDate={tomorrow} inputRef={tomorrowInputRef} />
          <GroupedTasks list={dated(tomorrow, tomorrow)} />
        </div>
      )}

      {active === "week" && renderWeek()}
      {active === "month" && renderMonth()}

      {active === "year" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span className="field-hint">Goals across {today.slice(0, 4)}</span>
            <SegmentedControl
              aria-label="Filter goals"
              value={yearFilter}
              onValueChange={(v) => setYearFilter(v as "all" | "active" | "done")}
              options={[
                { value: "all", label: "All" },
                { value: "active", label: "In progress" },
                { value: "done", label: "Completed" },
              ]}
            />
          </div>
          <div className="hairline-list">
            {filteredYearGoals.map((g) => {
              const linked = tasks.filter((t) => Number(t.goal_id) === Number(g.id));
              const done = linked.filter((t) => t.status === "done").length;
              const pct = linked.length ? Math.round((done / linked.length) * 100) : g.status === "done" ? 100 : 0;
              return (
                <button
                  key={g.id}
                  type="button"
                  className="row-item"
                  style={{ width: "100%", borderLeft: 0, borderRight: 0, borderTop: 0, background: "transparent", cursor: "pointer", textAlign: "left" }}
                  onClick={() => setDetailId(Number(g.id))}
                >
                  <Icon name="target" size={16} style={{ color: "var(--text-muted)" }} />
                  <span style={{ flex: 1, fontWeight: 500 }}>{String(g.title)}</span>
                  <ThemeChip themeId={g.theme_id as number | null} themes={themes} />
                  <span className="field-hint" style={{ width: 64, textTransform: "capitalize" }}>
                    {String(g.horizon)}
                  </span>
                  <span className="field-hint num" style={{ width: 88 }}>
                    {g.deadline ? `Due ${fmtDateShort(String(g.deadline))}` : "—"}
                  </span>
                  <div style={{ width: 100 }}>
                    <Progress value={pct} success={g.status === "done"} />
                  </div>
                  <span className="field-hint num" style={{ width: 42, textAlign: "right" }}>
                    {done}/{linked.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {active === "themes" && <ThemeManager />}

      {showGoal && <GoalForm onClose={() => setShowGoal(false)} />}
      {editing && <TaskEdit task={editing} onClose={() => setEditing(null)} />}
      {detail && (
        <GoalDetail
          goal={detail}
          tasks={tasks}
          entries={entries}
          themes={themes}
          money={money}
          onClose={() => setDetailId(null)}
          onEditTask={setEditing}
        />
      )}
      {quickAddDate && (
        <Modal
          title={`Plan for ${fmtDateLong(quickAddDate)}`}
          label="Quick add"
          onClose={() => setQuickAddDate(null)}
        >
          <QuickTask compact plannedDate={quickAddDate} onDone={() => setQuickAddDate(null)} />
        </Modal>
      )}
    </PageShell>
  );
}
