import { describe, expect, test } from "bun:test";
import type { AiSuggestedAction } from "./api";
import { parseStructuredOutput, sanitizeRepetitionLoops } from "./aiParser";

const task = (title: string) => ({ type: "create_task", title }) as unknown as AiSuggestedAction;

describe("parseStructuredOutput", () => {
  test("reads prose and a planner-actions block", () => {
    const raw =
      'Here is your plan.\n\n```planner-actions\n[{"type":"create_task","title":"Gym"}]\n```';
    const out = parseStructuredOutput(raw);
    expect(out.reply).toBe("Here is your plan.");
    expect(out.actions).toEqual([task("Gym")]);
  });

  test("accepts an object wrapper inside planner-actions", () => {
    const raw = '```planner-actions\n{"suggested_actions":[{"type":"complete_task"}]}\n```';
    expect(parseStructuredOutput(raw).actions).toEqual([{ type: "complete_task" }] as AiSuggestedAction[]);
  });

  test("ignores a malformed actions block but keeps the prose", () => {
    const raw = "Done.\n```planner-actions\n[not json\n```";
    const out = parseStructuredOutput(raw);
    expect(out.reply).toBe("Done.");
    expect(out.actions).toEqual([]);
  });

  test("reads a JSON wrapper with reply and suggested_actions", () => {
    const raw = '{"reply":"Hi","suggested_actions":[{"type":"create_goal"}]}';
    expect(parseStructuredOutput(raw)).toEqual({
      reply: "Hi",
      actions: [{ type: "create_goal" }] as AiSuggestedAction[],
    });
  });

  test("reads a fenced JSON wrapper", () => {
    const raw = '```json\n{"reply":"Fenced"}\n```';
    expect(parseStructuredOutput(raw).reply).toBe("Fenced");
  });

  test("recovers the reply from truncated JSON", () => {
    const raw = '{"reply":"I have got your pla';
    expect(parseStructuredOutput(raw)).toEqual({ reply: "I have got your pla", actions: [] });
  });

  test("unescapes recovered JSON text", () => {
    const raw = '{"reply":"line one\\nline \\"two\\"';
    expect(parseStructuredOutput(raw).reply).toBe('line one\nline "two"');
  });

  test("returns plain text unchanged", () => {
    expect(parseStructuredOutput("  just text  ")).toEqual({ reply: "just text", actions: [] });
  });
});

describe("sanitizeRepetitionLoops", () => {
  test("leaves short text alone", () => {
    expect(sanitizeRepetitionLoops("abcabc")).toBe("abcabc");
  });

  test("leaves normal text alone", () => {
    const text = "This is a normal sentence that has no repeated loop in it at all.";
    expect(sanitizeRepetitionLoops(text)).toBe(text);
  });

  test("trims a long repeated-token loop and keeps the prefix", () => {
    const text = "Your plan is ready. " + "ok-ok-ok-".repeat(1) + "xyzabc".repeat(12);
    const out = sanitizeRepetitionLoops(text);
    expect(out.startsWith("Your plan is ready")).toBe(true);
    expect(out).toContain("Response trimmed");
    expect(out).not.toContain("xyzabcxyzabcxyzabc");
  });

  test("returns a fallback when the loop starts at the beginning", () => {
    const out = sanitizeRepetitionLoops("abcdef".repeat(20));
    expect(out).toBe("The model hit a repetition loop. Try another model for cleaner replies.");
  });
});
