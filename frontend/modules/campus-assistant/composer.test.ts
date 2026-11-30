import { describe, expect, it } from "vitest";
import { decideKey, splitBilingual } from "./composer";
import { INSUFFICIENT_ANSWER } from "./answer";

const enter = { key: "Enter", shiftKey: false };

describe("decideKey", () => {
  it("sends on a plain Enter and blocks the newline", () => {
    expect(decideKey(enter, true)).toEqual({ preventDefault: true, send: true });
  });

  it("blocks the newline but does not send when sending is not allowed", () => {
    expect(decideKey(enter, false)).toEqual({ preventDefault: true, send: false });
  });

  it("leaves Shift+Enter alone so it adds a new line", () => {
    expect(decideKey({ key: "Enter", shiftKey: true }, true)).toEqual({ preventDefault: false, send: false });
  });

  it("does nothing while an input method is composing", () => {
    expect(decideKey({ ...enter, isComposing: true }, true)).toEqual({ preventDefault: false, send: false });
    expect(decideKey({ ...enter, keyCode: 229 }, true)).toEqual({ preventDefault: false, send: false });
  });

  it("ignores other keys", () => {
    expect(decideKey({ key: "a", shiftKey: false }, true)).toEqual({ preventDefault: false, send: false });
  });
});

describe("splitBilingual", () => {
  it("separates the English and Arabic of the no-source answer", () => {
    const { english, arabic } = splitBilingual(INSUFFICIENT_ANSWER.answer);
    expect(english).toBe("I couldn't find this in the official AUB pages I have. Please check the relevant AUB office or website.");
    expect(arabic.startsWith("لم أجد")).toBe(true);
  });

  it("keeps text with no Arabic whole", () => {
    expect(splitBilingual("  Just English.  ")).toEqual({ english: "Just English.", arabic: "" });
  });

  it("handles Arabic-only text", () => {
    expect(splitBilingual("مرحبا")).toEqual({ english: "", arabic: "مرحبا" });
  });
});
