import { Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArrowDown,
  ArrowRight,
  ArrowSquareOut,
  ArrowUp,
  ArrowsClockwise,
  Bell,
  CalendarBlank,
  CalendarPlus,
  Camera,
  CaretDoubleRight,
  CaretDown,
  CaretLeft,
  CaretRight,
  ChartBar,
  ChartPie,
  Check,
  Clock,
  ClockCounterClockwise,
  Coins,
  Copy,
  CopySimple,
  Cpu,
  Database,
  DotsSixVertical,
  DotsThree,
  DownloadSimple,
  FileText,
  Fire,
  Folder,
  GearSix,
  Key,
  Lightning,
  ListChecks,
  MagnifyingGlass,
  Microphone,
  MicrophoneSlash,
  Minus,
  Palette,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Repeat,
  Shield,
  SidebarSimple,
  SignOut,
  SlidersHorizontal,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Square,
  SquaresFour,
  Stop,
  Tag as PhTag,
  Target,
  Timer,
  Trash,
  User,
  Wallet,
  Warning,
  X,
  type IconProps,
} from "@phosphor-icons/react";
import ScrollArea from "./ScrollArea";
import { ProviderLogo } from "./ProviderLogo";
import { TnmLogo } from "./TnmLogo";
import { addDays, dateToIso as apiDateToIso, isTauriRuntime, todayLocal, type Row } from "../lib/api";
import { isProviderReady } from "../lib/aiEngine";
import {
  useAiConfig,
  useAiUsage,
  useCurrency,
  useGoalMut,
  useGoals,
  useRescheduleOverdue,
  useSettings,
  useTaskMut,
  useTasks,
  useThemes,
  useTimeEntries,
  useTimeMut,
  useTimer,
  useTimerSession,
} from "../lib/hooks";

/* ----------------------------------------------------------- Phosphor Icons */

const ICONS: Record<string, ComponentType<IconProps>> = {
  panelLeft: SidebarSimple,
  bell: Bell,
  grid: SquaresFour,
  target: Target,
  wallet: Wallet,
  chart: ChartBar,
  settings: GearSix,
  timer: Timer,
  square: Stop,
  pause: Pause,
  play: Play,
  calendarPlus: CalendarPlus,
  calendar: CalendarBlank,
  folder: Folder,
  plus: Plus,
  chevronLeft: CaretLeft,
  chevronRight: CaretRight,
  caretDown: CaretDown,
  caretDoubleRight: CaretDoubleRight,
  download: DownloadSimple,
  database: Database,
  clock: Clock,
  alert: Warning,
  palette: Palette,
  tag: PhTag,
  check: Check,
  x: X,
  trash: Trash,
  dots: DotsThree,
  drag: DotsSixVertical,
  archive: Archive,
  pie: ChartPie,
  refresh: ArrowsClockwise,
  shield: Shield,
  coins: Coins,
  sparkles: Sparkle,
  edit: PencilSimple,
  send: ArrowUp,
  search: MagnifyingGlass,
  key: Key,
  user: User,
  logout: SignOut,
  external: ArrowSquareOut,
  fileText: FileText,
  zap: Lightning,
  mic: Microphone,
  micOff: MicrophoneSlash,
  volume: SpeakerHigh,
  volumeOff: SpeakerSlash,
  repeat: Repeat,
  flame: Fire,
  arrowRight: ArrowRight,
  arrowUp: ArrowUp,
  arrowDown: ArrowDown,
  copy: Copy,
  sliders: SlidersHorizontal,
  camera: Camera,
  history: ClockCounterClockwise,
  listChecks: ListChecks,
  cpu: Cpu,
  minus: Minus,
  maximize: Square,
  restore: CopySimple,
};

export function Icon({
  name,
  size = 18,
  className,
  style,
  weight = "regular",
}: {
  name: keyof typeof ICONS | string;
  size?: number;
  className?: string;
  style?: CSSProperties;
  weight?: IconProps["weight"];
}) {
  const Cmp = ICONS[name] ?? SquaresFour;
  return (
    <Cmp
      size={size}
      weight={weight}
      className={className}
      style={{ flex: "0 0 auto", ...style }}
      aria-hidden="true"
    />
  );
}

/* ------------------------------------------------------------------ Helpers */

export const fmtHours = (mins: number) => {
  if (!mins || mins <= 0) return "0m";
  if (mins < 1) return "<1m";
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (m === 60) return `${h + 1}h`;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
};

export const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const entryMinutes = (e: Row) => {
  const end = e.end_utc ? new Date(String(e.end_utc)).getTime() : Date.now();
  return Math.max(0, (end - new Date(String(e.start_utc)).getTime()) / 60000);
};

export function fmtDateLong(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
export function fmtDateShort(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
export function fmtMonth(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}
export function currentMonth() {
  return todayLocal().slice(0, 7);
}
export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export const dateToIso = apiDateToIso;

/* ------------------------------------------------------------------- Toasts */

export type ToastType = "success" | "error" | "information" | "warning";

export interface ToastInput {
  type?: ToastType;
  title: string;
  description?: string;
}

interface ToastItem extends ToastInput {
  id: number;
}

const ToastContext = createContext<{ toast: (item: ToastInput) => void }>({
  toast: () => {},
});

let toastCounter = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = toastCounter++;
      setItems((prev) => [...prev.slice(-3), { ...input, id }]);
      setTimeout(() => dismiss(id), 3600);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {items.length > 0 &&
        createPortal(
          <div className="tnm-toast-stack" role="region" aria-label="Notifications">
            {items.map((item) => (
              <div key={item.id} className={`tnm-toast is-${item.type ?? "information"}`} role="status">
                <span className="tnm-toast-dot" aria-hidden="true" />
                <div className="tnm-toast-copy">
                  <div className="tnm-toast-title">{item.title}</div>
                  {item.description && <div className="tnm-toast-desc">{item.description}</div>}
                </div>
                <button
                  type="button"
                  className="tnm-toast-close"
                  aria-label="Dismiss"
                  onClick={() => dismiss(item.id)}
                >
                  <Icon name="x" size={12} />
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/* --------------------------------------------------------------- Primitives */

export function Button({
  children,
  variant = "secondary",
  size,
  className = "",
  type = "button",
  ...props
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm";
  className?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  return (
    <button
      type={type}
      className={`btn btn-${variant}${size === "sm" ? " btn-sm" : ""}${className ? ` ${className}` : ""}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  inputRef,
  className = "",
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  return <input ref={inputRef} className={`input${className ? ` ${className}` : ""}`} {...rest} />;
}

export function Textarea({
  className = "",
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`textarea${className ? ` ${className}` : ""}`} {...props} />;
}

interface DropdownOption {
  value: string;
  label: string;
}

function DropdownField({
  value,
  onChange,
  options,
  placeholder = "Select…",
  className = "",
  ariaLabel,
  searchable = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [pos, setPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    minWidth: number;
    maxWidth: number;
    listMaxHeight: number;
    openUp: boolean;
  } | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    if (!searchable) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q),
    );
  }, [options, query, searchable]);

  const computePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spaceBelow = vh - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 210 && spaceAbove > spaceBelow;
    const avail = Math.max(130, Math.min(280, openUp ? spaceAbove : spaceBelow));
    const maxWidth = Math.min(360, vw - 16);
    const minWidth = Math.min(Math.max(rect.width, searchable ? 220 : 168), maxWidth);
    const left = Math.max(8, Math.min(rect.left, vw - minWidth - 8));
    setPos({
      left,
      ...(openUp ? { bottom: vh - rect.top + 5 } : { top: rect.bottom + 5 }),
      minWidth,
      maxWidth,
      listMaxHeight: Math.max(100, avail - (searchable ? 42 : 8)),
      openUp,
    });
  }, [searchable]);

  useEffect(() => {
    if (!open) return;
    computePos();
    const selIdx = filtered.findIndex((o) => o.value === value);
    setActiveIdx(selIdx >= 0 ? selIdx : 0);
    if (searchable) setTimeout(() => searchRef.current?.focus(), 10);

    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      computePos();
    };
    document.addEventListener("mousedown", onDocDown);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", computePos);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", computePos);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, computePos, searchable]);

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && filtered[activeIdx]) {
      e.preventDefault();
      onChange(filtered[activeIdx].value);
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  return (
    <div ref={wrapRef} className="combobox-wrap">
      <button
        ref={triggerRef}
        type="button"
        className={`combobox-trigger${open ? " is-open" : ""}${className ? ` ${className}` : ""}`}
        aria-label={ariaLabel ?? placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setQuery("");
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setQuery("");
            setOpen(true);
          } else if (open) {
            handleMenuKeyDown(e);
          }
        }}
      >
        <span className={`combobox-val${selected ? "" : " is-placeholder"}`}>
          {selected ? selected.label : value || placeholder}
        </span>
        <Icon name="caretDown" size={11} className={`combobox-caret${open ? " is-open" : ""}`} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            className={`combobox-menu${pos.openUp ? " is-up" : ""}`}
            role="listbox"
            aria-label={ariaLabel ?? placeholder}
            style={{
              position: "fixed",
              left: pos.left,
              top: pos.top,
              bottom: pos.bottom,
              minWidth: pos.minWidth,
              maxWidth: pos.maxWidth,
              zIndex: 450,
            }}
            onKeyDown={handleMenuKeyDown}
          >
            {searchable && (
              <div className="combobox-search-wrap">
                <Icon name="search" size={13} className="combobox-search-icon" />
                <input
                  ref={searchRef}
                  type="text"
                  className="combobox-search"
                  placeholder="Search…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIdx(0);
                  }}
                />
              </div>
            )}
            <ScrollArea className="combobox-options" style={{ maxHeight: pos.listMaxHeight }}>
              {filtered.length === 0 ? (
                <div className="combobox-empty">No matches</div>
              ) : (
                filtered.map((opt, idx) => {
                  const isSel = opt.value === value;
                  const isHi = idx === activeIdx;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      className={`combobox-opt${isSel ? " is-selected" : ""}${isHi ? " is-highlighted" : ""}`}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                    >
                      <span className="combobox-opt-lbl">{opt.label}</span>
                      {isSel && <Icon name="check" size={12} weight="bold" className="combobox-check" />}
                    </button>
                  );
                })
              )}
            </ScrollArea>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function SelectField(props: {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return <DropdownField {...props} searchable={false} />;
}

export function ComboboxField(props: {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return <DropdownField {...props} searchable />;
}

export function DateField({
  value,
  onChange,
  ariaLabel,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <input
      type="date"
      className={`input${className ? ` ${className}` : ""}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel ?? "Date"}
    />
  );
}

export function TimeField({
  value,
  onChange,
  ariaLabel,
  className = "",
  step = 15,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
  step?: number;
}) {
  return (
    <input
      type="time"
      step={step * 60}
      className={`input${className ? ` ${className}` : ""}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel ?? "Time"}
    />
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className={`tnm-check${checked ? " is-checked" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
    >
      {checked && <Icon name="check" size={10} weight="bold" />}
    </button>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`tnm-switch${checked ? " is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="tnm-switch-knob" />
    </button>
  );
}

export function SegmentedControl({
  value,
  onValueChange,
  options,
  className = "",
  "aria-label": ariaLabel,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <div
      className={`seg-control${className ? ` ${className}` : ""}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          className={`seg-btn${value === opt.value ? " is-active" : ""}`}
          onClick={() => onValueChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Popover({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  showClose = false,
  align = "end",
  side = "bottom",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  title?: string;
  description?: string;
  showClose?: boolean;
  align?: "start" | "end" | "center";
  side?: "top" | "bottom";
  children: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={wrapRef} className="popover-wrap">
      <div
        className="popover-trigger-slot"
        onClick={(e) => {
          e.stopPropagation();
          onOpenChange(!open);
        }}
      >
        {trigger}
      </div>
      {open && (
        <div
          className={`popover-panel align-${align} side-${side}`}
          role="dialog"
          onClick={(e) => e.stopPropagation()}
        >
          {(title || showClose) && (
            <div className="popover-head">
              <div className="popover-head-copy">
                {title && <div className="popover-title">{title}</div>}
                {description && <div className="popover-desc">{description}</div>}
              </div>
              {showClose && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Close"
                  onClick={() => onOpenChange(false)}
                >
                  <Icon name="x" size={13} />
                </button>
              )}
            </div>
          )}
          <div className="popover-content">{children}</div>
        </div>
      )}
    </div>
  );
}

export function Tag({
  children,
  color = "neutral",
  className = "",
  style,
}: {
  children: ReactNode;
  color?: "neutral" | "green" | "red" | "blue" | "purple" | "orange" | string;
  size?: "sm" | "md";
  className?: string;
  style?: CSSProperties;
}) {
  const known = ["neutral", "green", "red", "blue", "purple", "orange"].includes(color);
  return (
    <span
      className={`chip ${known ? `chip-${color}` : "chip-neutral"}${className ? ` ${className}` : ""}`}
      style={style}
    >
      {children}
    </span>
  );
}

export function ThemeChip({ themeId, themes }: { themeId: number | null; themes: Row[] }) {
  const t = themes.find((x) => Number(x.id) === Number(themeId));
  if (!t) {
    return (
      <span className="theme-inline is-muted">
        <span className="theme-dot" style={{ background: "var(--warning)" }} />
        <span>Unaligned</span>
      </span>
    );
  }
  const color = String(t.color || "var(--accent)");
  return (
    <span className="theme-inline">
      <span className="theme-dot" style={{ background: color }} />
      <span>{String(t.name)}</span>
    </span>
  );
}

const STATE_COLOR: Record<string, "neutral" | "green" | "red" | "blue" | "purple" | "orange"> = {
  planned: "neutral",
  done: "green",
  complete: "green",
  overdue: "red",
  active: "blue",
  high: "orange",
};

export function StateChip({ status, label }: { status: string; label?: string }) {
  return (
    <Tag color={STATE_COLOR[status] ?? "neutral"}>
      {label ?? status}
    </Tag>
  );
}

export function Progress({
  value,
  success = false,
  slim = false,
  color,
}: {
  value: number;
  success?: boolean;
  slim?: boolean;
  color?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={`tnm-progress${slim ? " is-slim" : ""}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`tnm-progress-fill${success ? " is-success" : ""}`}
        style={{
          width: `${clamped}%`,
          background: success ? "var(--success)" : color,
        }}
      />
    </div>
  );
}

/** An amount with the currency symbol set smaller, so the Bai Jamjuree digits carry the weight. */
export function Money({
  minor,
  amount,
  className = "",
  hideSign = false,
}: {
  minor?: number;
  amount?: number;
  className?: string;
  hideSign?: boolean;
}) {
  const { parts, partsOf } = useCurrency();
  const rawMinor = minor ?? 0;
  const rawAmount = amount ?? 0;
  const effectiveMinor = hideSign ? Math.abs(rawMinor) : rawMinor;
  const effectiveAmount = hideSign ? Math.abs(rawAmount) : rawAmount;
  const { symbol, value, symbolLast } =
    amount === undefined ? parts(effectiveMinor) : partsOf(effectiveAmount);
  const cleanValue = hideSign ? value.replace(/^[+-]/, "") : value;
  const mark = symbol ? <span className="currency-symbol">{symbol}</span> : null;
  return (
    <span className={`money-val num${className ? ` ${className}` : ""}`}>
      {symbolLast ? (
        <>
          {cleanValue}
          {mark}
        </>
      ) : (
        <>
          {mark}
          {cleanValue}
        </>
      )}
    </span>
  );
}

export function Card({
  className = "",
  children,
  ...rest
}: {
  className?: string;
  children: ReactNode;
  id?: string;
  style?: CSSProperties;
  onClick?: () => void;
}) {
  return (
    <div className={`card${className ? ` ${className}` : ""}`} {...rest}>
      {children}
    </div>
  );
}

export function Section({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`page-section${className ? ` ${className}` : ""}`}>{children}</div>;
}

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`field${className ? ` ${className}` : ""}`}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function Alert({
  type = "information",
  title,
  description,
  actions,
}: {
  type?: "information" | "warning" | "error" | "success";
  variant?: "soft" | "solid";
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={`tnm-alert is-${type}`} role="status">
      <Icon
        name={type === "error" || type === "warning" ? "alert" : type === "success" ? "check" : "bell"}
        size={16}
        className="tnm-alert-icon"
      />
      <div className="tnm-alert-body">
        <div className="tnm-alert-title">{title}</div>
        {description && <div className="tnm-alert-desc">{description}</div>}
        {actions && <div className="tnm-alert-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function PageHead({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  meta?: ReactNode;
  stats?: { label: string; value: string }[];
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="page-head-main">
        <div className="page-title-line">
          <h1 className="page-title">{title}</h1>
          {subtitle && <span className="page-sub">{subtitle}</span>}
        </div>
        {meta && <div className="page-meta">{meta}</div>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

/* ----------------------------------------------------------- Right Rail Ctx */

interface RightRailCtxValue {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  toggle: () => void;
}

const RightRailContext = createContext<RightRailCtxValue>({
  collapsed: false,
  setCollapsed: () => {},
  toggle: () => {},
});

export function useRightRail() {
  return useContext(RightRailContext);
}

export function PageShell({
  children,
  rail,
  fullHeight = false,
}: {
  children: ReactNode;
  rail?: ReactNode;
  /** Fills the viewport and lets the page own its scrolling, e.g. a docked composer. */
  fullHeight?: boolean;
}) {
  const { collapsed } = useRightRail();
  return (
    <div className="workspace-split">
      {fullHeight ? (
        <div className="workspace-main workspace-main--fixed">{children}</div>
      ) : (
        <ScrollArea className="workspace-scroll">
          <div className="workspace-main">{children}</div>
        </ScrollArea>
      )}
      {rail && (
        <div
          className={`right-rail-wrap${collapsed ? " is-collapsed" : ""}`}
          aria-hidden={collapsed || undefined}
          inert={collapsed}
        >
          <ScrollArea className="right-rail-scroll">
            <aside className="right-rail" aria-label="Inspector">
              {rail}
            </aside>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

export function RailHeader({ title }: { title: string }) {
  const { toggle } = useRightRail();
  return (
    <div className="rail-head">
      <span className="eyebrow">{title}</span>
      <button
        type="button"
        className="icon-btn"
        aria-label="Collapse panel"
        title="Collapse panel"
        onClick={toggle}
      >
        <Icon name="caretDoubleRight" size={13} />
      </button>
    </div>
  );
}

/* --------------------------------------------------------------- App Shell */

const NAV = [
  { to: "/today", label: "Today", icon: "grid" },
  { to: "/routines", label: "Routines", icon: "repeat" },
  { to: "/goals", label: "Goals", icon: "target" },
  { to: "/money", label: "Money", icon: "wallet" },
  { to: "/reports", label: "Reports", icon: "chart" },
  { to: "/ai", label: "AI Coach", icon: "sparkles" },
] as const;

const TITLES: Record<string, string> = {
  "/": "Today",
  "/today": "Today",
  "/routines": "Routines",
  "/goals": "Goals",
  "/money": "Money",
  "/reports": "Reports",
  "/ai": "AI Coach",
  "/settings": "Settings",
  "/first-run": "First run",
};

function formatDurationMs(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function useRunning() {
  const { data: entries = [] } = useTimeEntries();
  const { data: tasks = [] } = useTasks();
  const session = useTimerSession();
  const running = entries.find((e) => e.end_utc == null);
  const paused = !running && session?.paused ? session : null;
  const activeTaskId = running ? Number(running.task_id) : paused ? paused.taskId : null;
  const task =
    activeTaskId != null ? tasks.find((t) => Number(t.id) === activeTaskId) : undefined;
  const isPaused = Boolean(paused && task && task.status !== "done");
  const elapsedMs = running
    ? (session && !session.paused && session.taskId === Number(running.task_id)
        ? session.accumulatedMs
        : 0) + Math.max(0, Date.now() - new Date(String(running.start_utc)).getTime())
    : isPaused
      ? paused!.accumulatedMs
      : 0;

  return {
    running,
    pausedTaskId: isPaused ? paused!.taskId : null,
    activeTaskId: running ? Number(running.task_id) : isPaused ? paused!.taskId : null,
    isPaused,
    elapsedMs,
    task,
  };
}

function DynamicIslandTimer() {
  const { running, pausedTaskId, isPaused, elapsedMs, task } = useRunning();
  const { start, pause, stop } = useTimer();
  const navigate = useNavigate();
  const [, setNow] = useState(Date.now());

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  if (!running && !isPaused) return null;

  return (
    <div
      className={`dynamic-island${isPaused ? " is-paused" : ""}`}
      role="status"
      aria-live="polite"
      data-tauri-drag-region="false"
    >
      <button
        type="button"
        className="dynamic-island-main"
        onClick={() => navigate({ to: "/today" })}
        title={task ? String(task.title) : isPaused ? "Focus timer paused" : "Focus timer running"}
      >
        <span className="island-pulse" aria-hidden="true">
          {!isPaused && <span className="island-pulse-halo" />}
          <span className={`island-pulse-core${isPaused ? " is-paused" : ""}`} />
        </span>
        <span className="island-task">{task ? String(task.title) : "Focus timer"}</span>
        <span className="island-sep" aria-hidden="true" />
        <span className="island-time num">{formatDurationMs(elapsedMs)}</span>
      </button>
      {isPaused && pausedTaskId != null ? (
        <button
          type="button"
          className="island-ctrl is-resume"
          onClick={() => start.mutate(pausedTaskId)}
          aria-label="Resume timer"
          title="Resume timer"
        >
          <Icon name="play" size={10} weight="fill" style={{ marginLeft: 1 }} />
        </button>
      ) : (
        <button
          type="button"
          className="island-ctrl"
          onClick={() => pause.mutate()}
          aria-label="Pause timer"
          title="Pause timer"
        >
          <Icon name="pause" size={10} weight="fill" />
        </button>
      )}
      <button
        type="button"
        className="island-stop"
        onClick={() => stop.mutate()}
        aria-label="Stop timer"
        title="Stop timer"
      >
        <Icon name="square" size={8} weight="fill" />
      </button>
    </div>
  );
}

function WindowControls() {
  const [maximized, setMaximized] = useState(false);
  const tauri = isTauriRuntime();
  const isWindows = typeof navigator !== "undefined" && /Win/i.test(navigator.userAgent);

  useEffect(() => {
    if (!tauri) return;
    let active = true;
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const win = getCurrentWindow();
        if (active) setMaximized(await win.isMaximized());
        unlisten = await win.onResized(async () => {
          if (active) setMaximized(await win.isMaximized());
        });
      } catch {
        /* ignore outside Tauri */
      }
    })();
    return () => {
      active = false;
      unlisten?.();
    };
  }, [tauri]);

  if (!tauri) return null;

  const act = (fn: (w: Awaited<ReturnType<typeof import("@tauri-apps/api/window")["getCurrentWindow"]>>) => Promise<void>) => {
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => fn(getCurrentWindow()));
  };

  return (
    <div
      className="win-controls"
      data-tauri-drag-region="false"
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="win-btn"
        aria-label="Minimize"
        title="Minimize"
        onClick={() => act((w) => w.minimize())}
      >
        {isWindows ? (
          <span className="win-glyph" aria-hidden="true">{"\uE921"}</span>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <line x1="0" y1="5" x2="10" y2="5" stroke="currentColor" strokeWidth="1" />
          </svg>
        )}
      </button>
      <button
        type="button"
        className="win-btn"
        aria-label={maximized ? "Restore" : "Maximize"}
        title={maximized ? "Restore" : "Maximize"}
        onClick={() => act((w) => w.toggleMaximize())}
      >
        {isWindows ? (
          <span className="win-glyph" aria-hidden="true">{maximized ? "\uE923" : "\uE922"}</span>
        ) : maximized ? (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <rect x="0.5" y="2.5" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1" />
            <path d="M2.5 2.5V1.7A1.2 1.2 0 0 1 3.7 0.5H8.3A1.2 1.2 0 0 1 9.5 1.7V6.3A1.2 1.2 0 0 1 8.3 7.5H7.5" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <rect x="0.5" y="0.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
        )}
      </button>
      <button
        type="button"
        className="win-btn is-close"
        aria-label="Close"
        title="Close"
        onClick={() => act((w) => w.close())}
      >
        {isWindows ? (
          <span className="win-glyph" aria-hidden="true">{"\uE8BB"}</span>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" />
          </svg>
        )}
      </button>
    </div>
  );
}

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: aiConfig } = useAiConfig();
  const { data: aiUsage } = useAiUsage();
  const { data: tasks = [] } = useTasks();
  const { data: goals = [] } = useGoals();
  const { data: settings = {} } = useSettings();
  const reschedule = useRescheduleOverdue();

  const current = TITLES[location.pathname] ?? "Today";
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("tnm-sidebar-collapsed") === "1",
  );
  const [railCollapsed, setRailCollapsed] = useState(
    () => localStorage.getItem("tnm-right-rail-collapsed") === "1",
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem("tnm-sidebar-collapsed", sidebarCollapsed ? "1" : "0");
  }, [sidebarCollapsed]);

  useEffect(() => {
    localStorage.setItem("tnm-right-rail-collapsed", railCollapsed ? "1" : "0");
  }, [railCollapsed]);

  const today = todayLocal();
  const todayPlannedCount = tasks.filter(
    (t) => String(t.planned_date) === today && t.status !== "done",
  ).length;
  const activeGoalsCount = goals.filter((g) => g.status !== "done").length;
  const overdueTasks = tasks.filter((t) => String(t.planned_date) < today && t.status !== "done");
  const nextWeek = addDays(today, 7);
  const upcomingGoals = goals.filter(
    (g) => g.status !== "done" && g.deadline && String(g.deadline) >= today && String(g.deadline) <= nextWeek,
  );
  const alertCount = overdueTasks.length + upcomingGoals.length;

  const enabledProviders = (aiConfig?.providers ?? []).filter((p) => isProviderReady(p));
  const activeProvider =
    enabledProviders.find((p) => p.id === aiConfig?.activeProviderId) ?? enabledProviders[0];

  const navBadge = (to: string) => {
    if (to === "/today" && todayPlannedCount > 0) return String(todayPlannedCount);
    if (to === "/goals" && activeGoalsCount > 0) return String(activeGoalsCount);
    return "";
  };

  const navItem = (to: string, label: string, icon: string) => {
    const selected = location.pathname === to || (to === "/today" && location.pathname === "/");
    const badge = navBadge(to);
    return (
      <button
        key={to}
        type="button"
        className={`nav-item${selected ? " is-active" : ""}`}
        aria-current={selected ? "page" : undefined}
        onClick={() => navigate({ to })}
      >
        <Icon name={icon} size={16} weight={selected ? "fill" : "regular"} className="nav-icon" />
        <span className="nav-label">{label}</span>
        {badge && <span className="nav-badge num">{badge}</span>}
      </button>
    );
  };

  const handleTitleDoubleClick = () => {
    if (!isTauriRuntime()) return;
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => getCurrentWindow().toggleMaximize());
  };

  return (
    <RightRailContext.Provider
      value={{
        collapsed: railCollapsed,
        setCollapsed: setRailCollapsed,
        toggle: () => setRailCollapsed((c) => !c),
      }}
    >
      <div className="app-frame">
        <header
          className="titlebar"
          data-tauri-drag-region
          onDoubleClick={handleTitleDoubleClick}
        >
          <div className="tb-left" data-tauri-drag-region>
            <button
              type="button"
              className="tb-brand"
              data-tauri-drag-region="false"
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={() => navigate({ to: "/today" })}
              title="TNM — The New Me"
            >
              <TnmLogo size={20} />
              <span className="tb-wordmark">TNM</span>
            </button>
            <span className="tb-divider" aria-hidden="true" />
            <button
              type="button"
              className={`tb-icon-btn${!sidebarCollapsed ? " is-active" : ""}`}
              data-tauri-drag-region="false"
              onDoubleClick={(e) => e.stopPropagation()}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setSidebarCollapsed((c) => !c)}
            >
              <Icon name="panelLeft" size={15} />
            </button>
            <span className="tb-page-label" data-tauri-drag-region>
              {current}
            </span>
          </div>

          <div className="tb-center" data-tauri-drag-region>
            <DynamicIslandTimer />
          </div>

          <div className="tb-right" data-tauri-drag-region>
            <div
              className="tb-actions"
              data-tauri-drag-region="false"
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <Popover
                open={notifOpen}
                onOpenChange={setNotifOpen}
                side="bottom"
                align="end"
                title="Workspace pulse"
                description="Overdue tasks, deadlines, and backup status"
                showClose
                trigger={
                  <button
                    type="button"
                    className="tb-icon-btn notif-trigger"
                    aria-label="Notifications"
                    title="Notifications"
                  >
                    <Icon name="bell" size={15} />
                    {alertCount > 0 && <span className="notif-dot" aria-hidden="true" />}
                  </button>
                }
              >
                <div className="popover-stack">
                  {overdueTasks.length > 0 ? (
                    <div className="popover-item">
                      <div className="popover-item-copy">
                        <strong>
                          {overdueTasks.length} overdue {overdueTasks.length === 1 ? "task" : "tasks"}
                        </strong>
                        <span>Carry them forward to today.</span>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          reschedule.mutate(today);
                          setNotifOpen(false);
                        }}
                      >
                        Move to today
                      </Button>
                    </div>
                  ) : (
                    <div className="popover-item muted">
                      <Icon name="check" size={15} />
                      <span>Zero overdue tasks — you're caught up.</span>
                    </div>
                  )}

                  {upcomingGoals.length > 0 && (
                    <div className="popover-section">
                      <div className="popover-label">Deadlines this week</div>
                      {upcomingGoals.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          className="popover-link"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate({ to: "/goals" });
                          }}
                        >
                          <span>{String(g.title)}</span>
                          <span className="field-hint num">Due {fmtDateShort(String(g.deadline))}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="popover-foot">
                    <span className="field-hint">
                      Backup:{" "}
                      {settings.last_backup_at
                        ? new Date(settings.last_backup_at).toLocaleDateString()
                        : "Not configured"}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate({ to: "/reports" });
                      }}
                    >
                      Reports
                    </Button>
                  </div>
                </div>
              </Popover>

              <Popover
                open={acctOpen}
                onOpenChange={setAcctOpen}
                side="bottom"
                align="end"
                showClose
                title="TNM — The New Me"
                description={activeProvider ? `${activeProvider.name} · ${activeProvider.model}` : "Local-first workspace"}
                trigger={
                  <button type="button" className="avatar-btn" aria-label="Workspace and AI status">
                    NM
                  </button>
                }
              >
                <div className="popover-stack">
                  <div className="popover-status-row">
                    <span className={`chip ${activeProvider ? "chip-green" : "chip-neutral"}`}>
                      {activeProvider ? activeProvider.name : "AI not connected"}
                    </span>
                    {activeProvider && <span className="field-hint num">{activeProvider.model}</span>}
                  </div>
                  <div className="popover-ai-summary">
                    <div className="popover-ai-row">
                      <span className="field-hint">Today's AI usage</span>
                      <strong className="num" style={{ fontSize: 12 }}>
                        {(aiUsage?.today.total_tokens ?? 0).toLocaleString()} tok ·{" "}
                        {aiUsage?.today.requests ?? 0} calls
                      </strong>
                    </div>
                  </div>
                  <div className="popover-actions-col">
                    <Button
                      size="sm"
                      variant="primary"
                      className="btn-block"
                      onClick={() => {
                        setAcctOpen(false);
                        navigate({ to: "/ai" });
                      }}
                    >
                      <Icon name="sparkles" size={14} /> Open AI Coach
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="btn-block"
                      onClick={() => {
                        setAcctOpen(false);
                        navigate({ to: "/settings", search: { section: "ai-providers" } });
                      }}
                    >
                      <Icon name="sliders" size={14} /> Settings &amp; Providers
                    </Button>
                  </div>
                </div>
              </Popover>

              <span className="tb-divider" aria-hidden="true" />
              <button
                type="button"
                className={`tb-icon-btn${!railCollapsed ? " is-active" : ""}`}
                aria-label={railCollapsed ? "Show right panel" : "Hide right panel"}
                title={railCollapsed ? "Show right panel" : "Hide right panel"}
                onClick={() => setRailCollapsed((c) => !c)}
              >
                <Icon name="panelLeft" size={15} style={{ transform: "scaleX(-1)" }} />
              </button>
            </div>
            <WindowControls />
          </div>
        </header>

        <div className="app-body">
          <aside
            className={`sidebar${sidebarCollapsed ? " is-collapsed" : ""}`}
            aria-label="Main navigation"
            aria-hidden={sidebarCollapsed || undefined}
            inert={sidebarCollapsed}
          >
            <div className="sidebar-inner">
              <nav className="sidebar-nav">
                {NAV.map((item) => navItem(item.to, item.label, item.icon))}
              </nav>
              <div className="sidebar-footer">
                {navItem("/settings", "Settings", "settings")}
              </div>
            </div>
          </aside>
          <main className="main-host">
            <Outlet />
          </main>
        </div>
      </div>
    </RightRailContext.Provider>
  );
}

export function useFirstRunRedirect() {
  const { data: settings } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    if (settings && settings.first_run_done !== "1" && location.pathname !== "/first-run") {
      navigate({ to: "/first-run" });
    }
  }, [settings, navigate, location.pathname]);
}

/* ------------------------------------------------------------------- Tasks */

export function taskMinutes(taskId: number, entries: Row[]) {
  return entries
    .filter((e) => Number(e.task_id) === taskId)
    .reduce((sum, e) => sum + entryMinutes(e), 0);
}

export function TaskRow({
  task,
  themes,
  goals,
  entries,
  onEdit,
}: {
  task: Row;
  themes: Row[];
  goals: Row[];
  entries: Row[];
  onEdit?: (task: Row) => void;
}) {
  const { start, pause, stop } = useTimer();
  const mut = useTaskMut();
  const { toast } = useToast();
  const { running, pausedTaskId, elapsedMs } = useRunning();
  const goal = goals.find((g) => Number(g.id) === Number(task.goal_id));
  const theme = themes.find((th) => Number(th.id) === Number(task.theme_id));
  const mins = taskMinutes(Number(task.id), entries);
  const isRunning = Boolean(running && Number(running.task_id) === Number(task.id));
  const isPaused = !isRunning && pausedTaskId === Number(task.id);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!isRunning) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [isRunning]);

  const done = task.status === "done";
  const today = todayLocal();
  const overdue = !done && String(task.planned_date) < today;
  const est = task.estimate_mins ? Number(task.estimate_mins) : 0;
  const priority = String(task.priority ?? "normal");
  const hasNotes = Boolean(task.notes && String(task.notes).trim());

  const toggleDone = () => {
    if (!done && (isRunning || isPaused)) stop.mutate();
    mut.update.mutate({
      id: Number(task.id),
      row: { status: done ? "planned" : "done" },
    });
  };

  const moveToday = () => {
    mut.update.mutate(
      { id: Number(task.id), row: { planned_date: today } },
      { onSuccess: () => toast({ type: "success", title: "Moved task to today" }) },
    );
  };

  const metaParts: string[] = [
    theme ? String(theme.name) : "Unaligned",
    ...(goal ? [String(goal.title)] : []),
    ...(priority === "high" && !done ? ["High"] : []),
    ...(overdue
      ? [`Due ${fmtDateShort(String(task.planned_date))}`]
      : String(task.planned_date) !== today
        ? [fmtDateShort(String(task.planned_date))]
        : []),
    ...(est > 0 ? [`Est ${fmtHours(est)}`] : []),
  ];

  return (
    <div className={`row-item${isRunning ? " is-running" : ""}`}>
      <Checkbox
        checked={done}
        label={done ? "Mark not done" : "Mark done"}
        onChange={toggleDone}
      />
      <button type="button" className="item-main" onClick={() => onEdit?.(task)}>
        <span className={`item-title${done ? " is-done" : ""}`}>
          {String(task.title)}
          {hasNotes && <Icon name="fileText" size={12} className="note-dot" />}
        </span>
        <span className="item-meta">
          <span
            className="theme-dot"
            style={{
              background: theme ? String(theme.color || "var(--accent)") : "var(--border-strong)",
              opacity: done ? 0.5 : 1,
            }}
          />
          <span className="item-meta-text">{metaParts.join(" · ")}</span>
        </span>
      </button>
      {overdue && (
        <Button
          variant="ghost"
          size="sm"
          className="row-reschedule"
          title="Move to today"
          onClick={moveToday}
        >
          Today
        </Button>
      )}
      {!done && (
        <div className="row-timer-controls">
          {isRunning ? (
            <>
              <button
                type="button"
                className="row-play is-running"
                aria-label="Pause timer"
                title="Pause timer"
                onClick={(e) => {
                  e.stopPropagation();
                  pause.mutate();
                }}
              >
                <Icon name="pause" size={12} weight="fill" />
              </button>
              <button
                type="button"
                className="row-play is-stop"
                aria-label="Stop timer"
                title="Stop timer"
                onClick={(e) => {
                  e.stopPropagation();
                  stop.mutate();
                }}
              >
                <Icon name="square" size={11} weight="fill" />
              </button>
            </>
          ) : isPaused ? (
            <>
              <button
                type="button"
                className="row-play is-paused"
                aria-label="Resume timer"
                title="Resume timer"
                onClick={(e) => {
                  e.stopPropagation();
                  start.mutate(Number(task.id));
                }}
              >
                <Icon name="play" size={12} weight="fill" />
              </button>
              <button
                type="button"
                className="row-play is-stop"
                aria-label="Stop timer"
                title="Stop timer"
                onClick={(e) => {
                  e.stopPropagation();
                  stop.mutate();
                }}
              >
                <Icon name="square" size={11} weight="fill" />
              </button>
            </>
          ) : (
            <button
              type="button"
              className="row-play"
              aria-label="Start timer"
              title="Start timer"
              onClick={(e) => {
                e.stopPropagation();
                start.mutate(Number(task.id));
              }}
            >
              <Icon name="play" size={13} />
            </button>
          )}
        </div>
      )}
      <span className={`item-figure num${isRunning ? " is-running" : isPaused ? " is-paused" : ""}`}>
        {isRunning || isPaused ? formatDurationMs(elapsedMs) : mins > 0 ? fmtHours(mins) : "—"}
      </span>
    </div>
  );
}

export function QuickTask({
  plannedDate,
  defaultGoalId,
  onDone,
  inputRef,
  compact = false,
}: {
  plannedDate?: string;
  defaultGoalId?: string;
  onDone?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  compact?: boolean;
}) {
  const { data: themes = [] } = useThemes();
  const { data: goals = [] } = useGoals();
  const taskMut = useTaskMut();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [themeId, setThemeId] = useState("");
  const [goalId, setGoalId] = useState(defaultGoalId ?? "");

  useEffect(() => {
    if (themes.length === 0) {
      setThemeId("");
      return;
    }
    const stillExists = themes.some((t) => String(t.id) === themeId);
    if (!stillExists) {
      if (defaultGoalId) {
        const g = goals.find((x) => String(x.id) === defaultGoalId);
        if (g?.theme_id) {
          setThemeId(String(g.theme_id));
          return;
        }
      }
      setThemeId(String(themes[0].id));
    }
  }, [themes, themeId, defaultGoalId, goals]);

  const handleGoalChange = (nextGoalId: string) => {
    setGoalId(nextGoalId);
    if (nextGoalId) {
      const g = goals.find((x) => String(x.id) === nextGoalId);
      if (g?.theme_id) setThemeId(String(g.theme_id));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    const effectiveTheme = themeId || (themes[0] ? String(themes[0].id) : "");
    if (!trimmed || !effectiveTheme) return;
    await taskMut.insert.mutateAsync({
      title: trimmed,
      theme_id: Number(effectiveTheme),
      goal_id: goalId ? Number(goalId) : null,
      planned_date: plannedDate ?? todayLocal(),
      status: "planned",
      created_at: new Date().toISOString(),
      notes: "",
      estimate_mins: null,
      priority: "normal",
    });
    setTitle("");
    if (!defaultGoalId) setGoalId("");
    toast({ type: "success", title: "Task added" });
    onDone?.();
  };

  const activeGoals = goals.filter((g) => g.status !== "done" || String(g.id) === goalId);

  return (
    <form className={compact ? "quick-bar is-compact" : "quick-bar"} onSubmit={handleSubmit}>
      <div className="quick-bar-input-row">
        <Icon name="plus" size={15} className="quick-bar-icon" />
        <input
          ref={inputRef}
          type="text"
          className="quick-bar-input"
          placeholder={
            themes.length === 0
              ? "Create a theme on Goals first…"
              : compact
                ? "Add a task for today…"
                : "Add a task for today and press Enter…"
          }
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={themes.length === 0}
        />
      </div>
      <div className="quick-bar-controls">
        <div className="quick-bar-select-group">
          <SelectField
            className="quick-bar-select"
            value={themeId}
            onChange={setThemeId}
            placeholder="Theme"
            ariaLabel="Theme"
            options={themes.map((t) => ({ value: String(t.id), label: String(t.name) }))}
          />
          {!defaultGoalId && (
            <SelectField
              className="quick-bar-select"
              value={goalId}
              onChange={handleGoalChange}
              placeholder="No goal"
              ariaLabel="Goal"
              options={[
                { value: "", label: "No goal" },
                ...activeGoals.map((g) => ({ value: String(g.id), label: String(g.title) })),
              ]}
            />
          )}
        </div>
        <Button
          variant="primary"
          size="sm"
          type="submit"
          disabled={!title.trim() || themes.length === 0 || taskMut.insert.isPending}
        >
          Add
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ Modal */

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function Modal({
  title,
  label,
  onClose,
  children,
  footer,
}: {
  title: string;
  label?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <div className="modal-title-holder">
            {label && <span className="modal-label">{label}</span>}
            <h2 className="modal-title">{title}</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Close modal" onClick={onClose}>
            <Icon name="x" size={14} />
          </button>
        </div>
        <ScrollArea className="modal-scroll">
          <div className="modal-body">{children}</div>
        </ScrollArea>
        {footer && <div className="modal-actions">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* --------------------------------------------------------------- Time Edit */

export function EditTime({ entry, onClose }: { entry: Row; onClose: () => void }) {
  const mut = useTimeMut();
  const { toast } = useToast();
  const [start, setStart] = useState(toLocalInput(String(entry.start_utc)));
  const [end, setEnd] = useState(entry.end_utc ? toLocalInput(String(entry.end_utc)) : "");
  const [error, setError] = useState("");
  const [sDate, sTime = "09:00"] = start.split("T");
  const [eDate = "", eTime = ""] = end ? end.split("T") : ["", ""];

  const save = async () => {
    setError("");
    const startDate = new Date(start);
    const endDate = end ? new Date(end) : null;
    if (isNaN(startDate.getTime())) return setError("Start time is not valid.");
    if (endDate && isNaN(endDate.getTime())) return setError("End time is not valid.");
    if (endDate && endDate.getTime() <= startDate.getTime()) return setError("End must be after start.");
    await mut.update.mutateAsync({
      id: Number(entry.id),
      row: { start_utc: startDate.toISOString(), end_utc: endDate ? endDate.toISOString() : null },
    });
    toast({ type: "success", title: "Time entry updated" });
    onClose();
  };

  const remove = async () => {
    await mut.remove.mutateAsync(Number(entry.id));
    toast({ type: "success", title: "Time entry removed" });
    onClose();
  };

  return (
    <Modal
      title="Edit time entry"
      label="Time"
      onClose={onClose}
      footer={
        <>
          <Button variant="danger" onClick={remove}>
            <Icon name="trash" size={14} /> Delete
          </Button>
          <span className="spacer" />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="modal-grid">
        <Field label="Start">
          <div className="datetime-grid">
            <DateField value={sDate} onChange={(d) => setStart(`${d}T${sTime || "09:00"}`)} ariaLabel="Start date" />
            <TimeField step={5} value={sTime} onChange={(t) => setStart(`${sDate}T${t}`)} ariaLabel="Start time" />
          </div>
        </Field>
        <Field label="End" hint="Leave empty only if still running.">
          <div className="datetime-grid">
            <DateField
              value={eDate}
              onChange={(d) => setEnd(d ? `${d}T${eTime || sTime || "09:00"}` : "")}
              ariaLabel="End date"
            />
            <TimeField
              step={5}
              value={eTime}
              onChange={(t) => setEnd(`${eDate || sDate}T${t}`)}
              ariaLabel="End time"
            />
          </div>
        </Field>
      </div>
      <div className="time-chips">
        <Button size="sm" variant="secondary" onClick={() => setEnd(toLocalInput(new Date().toISOString()))}>
          Set end to now
        </Button>
        {end && (
          <Button size="sm" variant="ghost" onClick={() => setEnd("")}>
            Mark still running
          </Button>
        )}
      </div>
      {error && <span className="field-error">{error}</span>}
    </Modal>
  );
}

export function TimeToday({
  entries,
  tasks,
  onEdit,
}: {
  entries: Row[];
  tasks: Row[];
  onEdit: (e: Row) => void;
}) {
  const list = entries
    .filter((e) => localDay(String(e.start_utc)) === todayLocal())
    .sort((a, b) => String(b.start_utc).localeCompare(String(a.start_utc)));
  const total = list.reduce((s, e) => s + entryMinutes(e), 0);

  return (
    <div className="rail-section">
      <div className="rail-section-head">
        <span className="eyebrow">TIME TODAY</span>
        <span className="rail-fig num">{fmtHours(total)}</span>
      </div>
      {list.length === 0 ? (
        <div className="field-hint">No time tracked yet. Start a timer from any task.</div>
      ) : (
        <div className="rail-list">
          {list.map((e) => {
            const task = tasks.find((t) => Number(t.id) === Number(e.task_id));
            const live = !e.end_utc;
            const startStr = new Date(String(e.start_utc)).toLocaleTimeString(undefined, {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            });
            const endStr = e.end_utc
              ? new Date(String(e.end_utc)).toLocaleTimeString(undefined, {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                })
              : "now";
            return (
              <button
                key={e.id}
                type="button"
                className="session-row"
                onClick={() => onEdit(e)}
              >
                <div className="session-copy">
                  <span className={`session-title${live ? " is-live" : ""}`}>
                    {task ? String(task.title) : "Task"}
                  </span>
                  <span className="session-range num">
                    {startStr} – {endStr}
                  </span>
                </div>
                <span className={`session-dur num${live ? " is-live" : ""}`}>
                  {fmtHours(entryMinutes(e))}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- Task Edit */

export function TaskEdit({ task, onClose }: { task: Row; onClose: () => void }) {
  const { data: themes = [] } = useThemes();
  const { data: goals = [] } = useGoals();
  const { data: entries = [] } = useTimeEntries();
  const mut = useTaskMut();
  const timeMut = useTimeMut();
  const { toast } = useToast();

  const [title, setTitle] = useState(String(task.title));
  const [notes, setNotes] = useState(String(task.notes ?? ""));
  const [themeId, setThemeId] = useState(String(task.theme_id));
  const [goalId, setGoalId] = useState(task.goal_id ? String(task.goal_id) : "");
  const [planned, setPlanned] = useState(String(task.planned_date));
  const [status, setStatus] = useState(String(task.status || "planned"));
  const [priority, setPriority] = useState(String(task.priority || "normal"));
  const [estimate, setEstimate] = useState(task.estimate_mins ? String(task.estimate_mins) : "");
  const [customMins, setCustomMins] = useState("");
  const [editingEntry, setEditingEntry] = useState<Row | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const mine = entries.filter((e) => Number(e.task_id) === Number(task.id));
  const total = taskMinutes(Number(task.id), entries);
  const today = todayLocal();

  const addMinutes = async (mins: number) => {
    if (!Number.isFinite(mins) || mins <= 0) return;
    const end = new Date();
    const start = new Date(end.getTime() - mins * 60000);
    await timeMut.insert.mutateAsync({
      task_id: Number(task.id),
      start_utc: start.toISOString(),
      end_utc: end.toISOString(),
    });
    toast({ type: "success", title: `Added ${fmtHours(mins)}` });
  };

  const clearTime = async () => {
    await Promise.all(mine.map((e) => timeMut.remove.mutateAsync(Number(e.id))));
    toast({ type: "success", title: "Cleared tracked time" });
  };

  const save = async () => {
    if (!title.trim() || !themeId) return;
    const estNum = estimate.trim() ? Math.round(Number(estimate)) : null;
    await mut.update.mutateAsync({
      id: Number(task.id),
      row: {
        title: title.trim(),
        notes: notes.trim(),
        theme_id: Number(themeId),
        goal_id: goalId ? Number(goalId) : null,
        planned_date: planned || today,
        status,
        priority,
        estimate_mins: estNum && estNum > 0 ? estNum : null,
      },
    });
    toast({ type: "success", title: "Task saved" });
    onClose();
  };

  const removeTask = async () => {
    await mut.remove.mutateAsync(Number(task.id));
    toast({ type: "success", title: "Task deleted" });
    onClose();
  };

  return (
    <>
      <Modal
        title="Edit task"
        label="Task"
        onClose={onClose}
        footer={
          <>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" size={14} /> Delete
            </Button>
            <span className="spacer" />
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save} disabled={!title.trim() || !themeId}>
              Save changes
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="modal-stack"
        >
          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>

          <Field label="Notes">
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional context, checklist, or links…"
            />
          </Field>

          <div className="modal-grid">
            <Field label="Theme">
              <SelectField
                value={themeId}
                onChange={setThemeId}
                options={themes.map((t) => ({ value: String(t.id), label: String(t.name) }))}
              />
            </Field>
            <Field label="Planned date">
              <DateField value={planned} onChange={setPlanned} ariaLabel="Date" />
            </Field>
          </div>

          <div className="time-chips">
            <Button size="sm" variant="ghost" onClick={() => setPlanned(today)}>
              Today
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPlanned(addDays(today, 1))}>
              Tomorrow
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPlanned(addDays(today, 7))}>
              Next week
            </Button>
          </div>

          <div className="modal-grid">
            <Field label="Status">
              <SelectField
                value={status}
                onChange={setStatus}
                options={[
                  { value: "planned", label: "Planned" },
                  { value: "done", label: "Done" },
                ]}
              />
            </Field>
            <Field label="Priority">
              <SelectField
                value={priority}
                onChange={setPriority}
                options={[
                  { value: "low", label: "Low" },
                  { value: "normal", label: "Normal" },
                  { value: "high", label: "High" },
                ]}
              />
            </Field>
          </div>

          <div className="modal-grid">
            <Field label="Goal">
              <SelectField
                value={goalId}
                onChange={setGoalId}
                options={[
                  { value: "", label: "No goal" },
                  ...goals.map((g) => ({ value: String(g.id), label: String(g.title) })),
                ]}
              />
            </Field>
            <Field label="Estimate (minutes)">
              <Input
                inputMode="numeric"
                placeholder="e.g. 45"
                value={estimate}
                onChange={(e) => setEstimate(e.target.value.replace(/[^\d]/g, ""))}
              />
            </Field>
          </div>

          <div className="field">
            <span className="field-label">Time tracked</span>
            <div className="time-chips">
              <Tag color="neutral" className="num">
                {fmtHours(total)}
              </Tag>
              <Button size="sm" variant="secondary" onClick={() => addMinutes(15)}>
                +15m
              </Button>
              <Button size="sm" variant="secondary" onClick={() => addMinutes(30)}>
                +30m
              </Button>
              <Button size="sm" variant="secondary" onClick={() => addMinutes(60)}>
                +1h
              </Button>
              <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                <div style={{ width: 82 }}>
                  <Input
                    inputMode="numeric"
                    placeholder="mins"
                    value={customMins}
                    onChange={(e) => setCustomMins(e.target.value.replace(/[^\d]/g, ""))}
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!customMins || Number(customMins) <= 0}
                  onClick={() => {
                    addMinutes(Number(customMins));
                    setCustomMins("");
                  }}
                >
                  Log
                </Button>
              </div>
              <Button size="sm" variant="ghost" onClick={clearTime} disabled={mine.length === 0}>
                Clear all
              </Button>
            </div>
          </div>

          {mine.length > 0 && (
            <div>
              {mine.map((e) => (
                <div className="snapshot" key={e.id}>
                  <span className="meta num">
                    {fmtDateShort(localDay(String(e.start_utc)))} ·{" "}
                    {toLocalInput(String(e.start_utc)).slice(11)} →{" "}
                    {e.end_utc ? toLocalInput(String(e.end_utc)).slice(11) : "running"} ·{" "}
                    {fmtHours(entryMinutes(e))}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Edit entry"
                    onClick={() => setEditingEntry(e)}
                  >
                    <Icon name="edit" size={14} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Delete entry"
                    onClick={() => timeMut.remove.mutate(Number(e.id))}
                  >
                    <Icon name="x" size={14} />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {confirmDelete && (
            <Alert
              type="warning"
              title="Delete this task?"
              description={
                mine.length > 0
                  ? `This permanently deletes the task and its ${mine.length} time ${mine.length === 1 ? "entry" : "entries"}. Any linked money entries will remain unlinked.`
                  : "This permanently removes the task from every view."
              }
              actions={
                <>
                  <Button size="sm" variant="danger" onClick={removeTask}>
                    Delete task
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                    Keep it
                  </Button>
                </>
              }
            />
          )}
        </form>
      </Modal>
      {editingEntry && <EditTime entry={editingEntry} onClose={() => setEditingEntry(null)} />}
    </>
  );
}

/* --------------------------------------------------------------- Goal Form */

export function GoalForm({
  goal,
  onClose,
}: {
  goal?: Row;
  onClose: () => void;
}) {
  const { data: themes = [] } = useThemes();
  const mut = useGoalMut();
  const { toast } = useToast();
  const isEdit = Boolean(goal);

  const [title, setTitle] = useState(goal ? String(goal.title) : "");
  const [notes, setNotes] = useState(goal ? String(goal.notes ?? "") : "");
  const [horizon, setHorizon] = useState(goal ? String(goal.horizon || "month") : "month");
  const [deadline, setDeadline] = useState(goal?.deadline ? String(goal.deadline) : "");
  const [status, setStatus] = useState(goal ? String(goal.status || "active") : "active");
  const [themeId, setThemeId] = useState(
    goal ? String(goal.theme_id) : themes[0] ? String(themes[0].id) : "",
  );

  useEffect(() => {
    if (!themeId && themes[0]) setThemeId(String(themes[0].id));
  }, [themes, themeId]);

  const submit = async () => {
    if (!title.trim() || !themeId) return;
    if (isEdit && goal) {
      await mut.update.mutateAsync({
        id: Number(goal.id),
        row: {
          title: title.trim(),
          notes: notes.trim(),
          horizon,
          deadline: deadline || null,
          theme_id: Number(themeId),
          status,
        },
      });
      toast({ type: "success", title: "Goal updated" });
    } else {
      await mut.insert.mutateAsync({
        title: title.trim(),
        notes: notes.trim(),
        horizon,
        deadline: deadline || null,
        theme_id: Number(themeId),
        status: "active",
      });
      toast({ type: "success", title: "Goal created" });
    }
    onClose();
  };

  return (
    <Modal
      title={isEdit ? "Edit goal" : "New goal"}
      label="Goal"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!title.trim() || !themeId} onClick={submit}>
            {isEdit ? "Save changes" : "Create goal"}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="modal-stack"
      >
        <Field label="Title">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ship the redesign"
          />
        </Field>
        <Field label="Notes">
          <Textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What does success look like?"
          />
        </Field>
        <div className="modal-grid">
          <Field label="Horizon">
            <SelectField
              value={horizon}
              onChange={setHorizon}
              options={[
                { value: "week", label: "Week" },
                { value: "month", label: "Month" },
                { value: "year", label: "Year" },
              ]}
            />
          </Field>
          <Field label="Deadline">
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <DateField value={deadline} onChange={setDeadline} ariaLabel="Deadline" />
              {deadline && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="icon-btn"
                  aria-label="Clear deadline"
                  onClick={() => setDeadline("")}
                >
                  <Icon name="x" size={14} />
                </Button>
              )}
            </div>
          </Field>
        </div>
        <div className="modal-grid">
          <Field label="Theme">
            <SelectField
              value={themeId}
              onChange={setThemeId}
              placeholder="Theme"
              options={themes.map((t) => ({ value: String(t.id), label: String(t.name) }))}
            />
          </Field>
          {isEdit && (
            <Field label="Status">
              <SelectField
                value={status}
                onChange={setStatus}
                options={[
                  { value: "active", label: "In progress" },
                  { value: "done", label: "Completed" },
                ]}
              />
            </Field>
          )}
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------- Tabs */

const TabsCtx = createContext<{ value: string; onChange: (v: string) => void }>({
  value: "",
  onChange: () => {},
});

function Tabs({
  selectedKey,
  onSelectionChange,
  children,
}: {
  selectedKey: string;
  onSelectionChange: (k: string) => void;
  children: ReactNode;
}) {
  return (
    <TabsCtx.Provider value={{ value: selectedKey, onChange: onSelectionChange }}>
      <div className="tnm-tabs">{children}</div>
    </TabsCtx.Provider>
  );
}

function TabList({ children }: { children: ReactNode }) {
  return (
    <div className="tnm-tab-list" role="tablist">
      {children}
    </div>
  );
}

function Tab({ id, children }: { id: string; children: ReactNode }) {
  const { value, onChange } = useContext(TabsCtx);
  const active = value === id;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={`tnm-tab${active ? " is-active" : ""}`}
      onClick={() => onChange(id)}
    >
      {children}
    </button>
  );
}

function TabPanel({ id, children }: { id: string; children: ReactNode }) {
  const { value } = useContext(TabsCtx);
  if (value !== id) return null;
  return <div className="tnm-tab-panel">{children}</div>;
}

export const TabsWrap = { Tabs, TabList, Tab, TabPanel };
