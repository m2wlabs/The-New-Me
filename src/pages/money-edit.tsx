import { useState } from "react";
import { SegmentedControl, useToast } from "../components/ui";
import { todayLocal, type Row } from "../lib/api";
import { useCurrency, useMoneyMut } from "../lib/hooks";
import {
  Alert,
  Button,
  DateField,
  Field,
  Icon,
  Input,
  Modal,
  SelectField,
  Textarea,
} from "../components/ui";

export function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function monthEntries(entries: Row[], month: string) {
  return entries.filter((e) => String(e.date).startsWith(month));
}

/* ---------------------------------------------------------- Money Edit */

export function MoneyEdit({
  entry,
  goals,
  tasks,
  onClose,
}: {
  entry: Row;
  goals: Row[];
  tasks: Row[];
  onClose: () => void;
}) {
  const { code, digits, display, toBase } = useCurrency();
  const mut = useMoneyMut();
  const { toast } = useToast();

  const initialDisplay = display(Number(entry.amount_minor));
  const [amount, setAmount] = useState(
    digits > 0 ? initialDisplay.toFixed(digits) : String(Math.round(initialDisplay)),
  );
  const [direction, setDirection] = useState(String(entry.direction || "out"));
  const [category, setCategory] = useState(String(entry.category || ""));
  const [note, setNote] = useState(String(entry.note ?? ""));
  const [date, setDate] = useState(String(entry.date || todayLocal()));
  const [link, setLink] = useState(
    entry.goal_id ? `goal:${entry.goal_id}` : entry.task_id ? `task:${entry.task_id}` : "",
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const linkOptions = [
    { value: "", label: "No link" },
    ...goals.map((g) => ({ value: `goal:${g.id}`, label: `Goal · ${String(g.title)}` })),
    ...tasks.slice(-40).map((t) => ({ value: `task:${t.id}`, label: `Task · ${String(t.title)}` })),
  ];

  const save = async () => {
    setError("");
    const parsed = parseFloat(amount.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Enter a positive amount.");
      return;
    }
    const minor = toBase(parsed);
    if (minor <= 0) {
      setError("Amount is too small to record.");
      return;
    }
    if (!category.trim()) {
      setError("Category is required.");
      return;
    }
    const [kind, id] = link ? link.split(":") : ["", ""];
    await mut.update.mutateAsync({
      id: Number(entry.id),
      row: {
        amount_minor: minor,
        direction,
        category: category.trim(),
        note: note.trim(),
        date: date || todayLocal(),
        task_id: kind === "task" ? Number(id) : null,
        goal_id: kind === "goal" ? Number(id) : null,
      },
    });
    toast({ type: "success", title: "Entry updated" });
    onClose();
  };

  const remove = async () => {
    await mut.remove.mutateAsync(Number(entry.id));
    toast({ type: "success", title: "Entry deleted" });
    onClose();
  };

  return (
    <Modal
      title="Edit money entry"
      label="Money"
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
          <Button variant="primary" onClick={save}>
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
        className="modal-scroll-inner"
      >
        <div className="modal-grid">
          <Field label={`Amount (${code})`}>
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Direction">
            <SegmentedControl
              aria-label="Money direction"
              value={direction}
              onValueChange={setDirection}
              options={[
                { value: "in", label: "Money in" },
                { value: "out", label: "Money out" },
              ]}
            />
          </Field>
        </div>

        <div className="modal-grid">
          <Field label="Category">
            <Input value={category} onChange={(e) => setCategory(e.target.value)} />
          </Field>
          <Field label="Date">
            <DateField value={date} onChange={setDate} ariaLabel="Date" />
          </Field>
        </div>

        <Field label="Linked goal or task">
          <SelectField value={link} onChange={setLink} options={linkOptions} ariaLabel="Link" />
        </Field>

        <Field label="Note">
          <Textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional merchant, memo, or details…"
          />
        </Field>

        {error && <span className="field-error">{error}</span>}

        {confirmDelete && (
          <Alert
            type="warning"
            variant="soft"
            title="Delete this money entry?"
            description="This permanently removes it from your ledger and reports."
            actions={
              <>
                <Button size="sm" variant="danger" onClick={remove}>
                  Delete entry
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
  );
}

