import { useEffect, useRef, useState } from "react";
import { useVoiceNoteMut, useVoiceNotes } from "../lib/hooks";
import { Button, Icon, useToast } from "./ui";

const MAX_RECORD_MS = 3 * 60_000;
const MAX_DATA_URL_CHARS = 8 * 1024 * 1024;

function fmtDuration(ms: number) {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the audio."));
    reader.readAsDataURL(blob);
  });
}

/** Reads a clip's length from its metadata; 0 when the browser cannot decode the format. */
function audioDurationMs(dataUrl: string) {
  return new Promise<number>((resolve) => {
    const probe = new Audio();
    probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? probe.duration * 1000 : 0);
    probe.onerror = () => resolve(0);
    probe.src = dataUrl;
  });
}

/** Voice memos attached to one calendar day: record from the mic, or attach an audio file. */
export function DayVoices({ date }: { date: string }) {
  const { data: notes = [] } = useVoiceNotes();
  const mut = useVoiceNoteMut();
  const { toast } = useToast();

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const dateRef = useRef(date);
  dateRef.current = date;

  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => {
    return () => {
      stopTimer();
      const rec = recorderRef.current;
      if (rec && rec.state !== "inactive") rec.stop();
    };
  }, []);

  const save = async (blob: Blob, durationMs: number) => {
    if (!blob.size) return;
    try {
      const audio = await blobToDataUrl(blob);
      if (audio.length > MAX_DATA_URL_CHARS) {
        toast({ type: "error", title: "Voice note is too large", description: "Keep clips under about 4 minutes." });
        return;
      }
      if (durationMs <= 0) durationMs = await audioDurationMs(audio);
      await mut.insert.mutateAsync({
        date: dateRef.current,
        title: "",
        mime: blob.type || "audio/webm",
        duration_ms: Math.round(durationMs),
        audio,
        created_at: new Date().toISOString(),
      });
      toast({ type: "success", title: "Voice note saved" });
    } catch {
      // The mutation hook already reports write failures (including a full browser preview store).
    }
  };

  const stopRecording = () => {
    stopTimer();
    setRecording(false);
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const mime = rec.mimeType || "audio/webm";
        void save(new Blob(chunksRef.current, { type: mime.split(";")[0] }), Date.now() - startedAtRef.current);
        chunksRef.current = [];
      };
      rec.start();
      recorderRef.current = rec;
      startedAtRef.current = Date.now();
      setElapsed(0);
      setRecording(true);
      // Recording is capped so one memo cannot grow past the storage guard.
      timerRef.current = setInterval(() => {
        const ms = Date.now() - startedAtRef.current;
        setElapsed(ms);
        if (ms >= MAX_RECORD_MS && rec.state !== "inactive") stopRecording();
      }, 200);
    } catch (err) {
      toast({
        type: "error",
        title: "Could not access the microphone",
        description: String((err as Error)?.message ?? err),
      });
    }
  };

  const attach = async (file: File | undefined) => {
    if (file) await save(file, 0);
  };

  const dayNotes = notes
    .filter((note) => String(note.date) === date)
    .sort((a, b) => Number(b.id) - Number(a.id));

  return (
    <div className="voice-notes">
      <div className="voice-notes-head">
        <span className="eyebrow">VOICE NOTES</span>
        <span className="spacer" />
        {recording ? (
          <>
            <span className="recording-dot" />
            <span className="field-hint num">{fmtDuration(elapsed)}</span>
            <Button size="sm" variant="danger" onClick={stopRecording}>
              <Icon name="micOff" size={12} /> Stop
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="secondary" onClick={() => void startRecording()}>
              <Icon name="mic" size={12} /> Record
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="icon-btn"
              aria-label="Attach audio"
              title="Attach audio"
              onClick={() => fileRef.current?.click()}
            >
              <Icon name="plus" size={12} />
            </Button>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            void attach(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {dayNotes.length === 0 && !recording && (
        <div className="field-hint">No voice notes for this day.</div>
      )}

      {dayNotes.map((note) => (
        <div className="voice-note-row" key={note.id}>
          <audio controls preload="none" src={String(note.audio)} />
          <div className="voice-note-foot">
            <span className="voice-note-meta">
              {Number(note.duration_ms) > 0 ? fmtDuration(Number(note.duration_ms)) : "Audio"} ·{" "}
              {fmtTime(String(note.created_at))}
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Delete voice note"
              onClick={() => mut.remove.mutate(Number(note.id))}
            >
              <Icon name="trash" size={12} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
