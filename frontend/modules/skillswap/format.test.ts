import { describe, expect, it } from "vitest";
import {
  highlight,
  linkParts,
  matchReason,
  partsText,
  posterFacts,
  readNotice,
  reasonText,
  resultCountText,
  skillSwapText,
} from "./format";

const marked = (runs: ReturnType<typeof highlight>) => runs.filter((run) => run.match).map((run) => run.text);

describe("highlight", () => {
  it("marks every place the term appears, ignoring case, and keeps the text whole", () => {
    const runs = highlight("Python basics, then more python", "PYTHON");
    expect(marked(runs)).toEqual(["Python", "python"]);
    expect(runs.map((run) => run.text).join("")).toBe("Python basics, then more python");
  });

  it("marks the whole term, as the search matched it", () => {
    expect(marked(highlight("Guitar basics and basic guitar", "guitar basics"))).toEqual(["Guitar basics"]);
  });

  it("marks Arabic text", () => {
    const runs = highlight("أستطيع تعليم اللغة العربية للمبتدئين", "اللغة العربية");
    expect(marked(runs)).toEqual(["اللغة العربية"]);
    expect(runs.map((run) => run.text).join("")).toBe("أستطيع تعليم اللغة العربية للمبتدئين");
  });

  it("takes % and _ literally, like the escaped ILIKE search", () => {
    expect(marked(highlight("Raise your GPA by 50% with snake_case tips", "50%"))).toEqual(["50%"]);
    expect(marked(highlight("snake_case and snakeXcase", "snake_case"))).toEqual(["snake_case"]);
    expect(marked(highlight("anything at all", "%"))).toEqual([]);
    expect(marked(highlight("anything at all", "_"))).toEqual([]);
  });

  it("takes regular-expression symbols literally", () => {
    expect(marked(highlight("C++ (and C#)", "c++ (and"))).toEqual(["C++ (and"]);
    expect(marked(highlight("a.b and axb", "a.b"))).toEqual(["a.b"]);
  });

  it("marks nothing without a term, or when it isn't there", () => {
    expect(highlight("Python", "")).toEqual([{ kind: "text", text: "Python", match: false }]);
    expect(marked(highlight("Python", "French"))).toEqual([]);
    expect(highlight("", "python")).toEqual([]);
  });
});

describe("linkParts", () => {
  it("turns web addresses into links shown by their domain", () => {
    expect(linkParts("Notes at https://www.notion.so/aub/python-notes, ask me")).toEqual([
      { kind: "text", text: "Notes at " },
      { kind: "link", href: "https://www.notion.so/aub/python-notes", domain: "notion.so" },
      { kind: "text", text: ", ask me" },
    ]);
  });

  it("leaves sentence punctuation out of the address but keeps balanced brackets", () => {
    expect(linkParts("(see http://example.com/a).")).toEqual([
      { kind: "text", text: "(see " },
      { kind: "link", href: "http://example.com/a", domain: "example.com" },
      { kind: "text", text: ")." },
    ]);
    expect(linkParts("https://en.wikipedia.org/wiki/Python_(programming_language)")[0]).toEqual({
      kind: "link",
      href: "https://en.wikipedia.org/wiki/Python_(programming_language)",
      domain: "en.wikipedia.org",
    });
    expect(linkParts("رابط: https://example.com/درس،")).toEqual([
      { kind: "text", text: "رابط: " },
      { kind: "link", href: "https://example.com/%D8%AF%D8%B1%D8%B3", domain: "example.com" },
      { kind: "text", text: "،" },
    ]);
  });

  it("never makes mail, phone or script links", () => {
    for (const text of [
      "Email me at sami@mail.aub.edu",
      "mailto:sami@mail.aub.edu",
      "Call 70 123 456 or tel:+96170123456",
      "javascript:alert(1)",
      "ftp://files.example.com",
    ]) {
      expect(linkParts(text).every((part) => part.kind === "text")).toBe(true);
    }
  });

  it("shows a look-alike international domain in its xn-- form", () => {
    const [link] = linkParts("https://аub.edu/login");
    expect(link).toMatchObject({ kind: "link", domain: "xn--ub-6kc.edu" });
  });
});

describe("skillSwapText", () => {
  it("marks the term in the text around a link", () => {
    const parts = skillSwapText("Python tutor: https://python.org then Python again", "python");
    expect(parts.filter((part) => part.kind === "text" && part.match)).toHaveLength(2);
    expect(parts.find((part) => part.kind === "link")).toMatchObject({ domain: "python.org" });
    expect(partsText(parts)).toBe("Python tutor: python.org then Python again");
  });
});

describe("matchReason", () => {
  const swap = { canTeach: "Python for CMPS 200", wantsToLearn: "Calculus, and some Python practice" };

  it("says what the student offers and wants, in plain words", () => {
    expect(reasonText(matchReason(swap, { q: "", field: "teach" }))).toBe(
      "Offers: Python for CMPS 200 · Wants: Calculus, and some Python practice",
    );
  });

  it("marks the term only in the box that was searched", () => {
    const [offers, wants] = matchReason(swap, { q: "python", field: "teach" });
    expect(offers.parts.some((part) => part.kind === "text" && part.match)).toBe(true);
    expect(wants.parts.some((part) => part.kind === "text" && part.match)).toBe(false);

    const [offersAgain, wantsAgain] = matchReason(swap, { q: "python", field: "learn" });
    expect(offersAgain.parts.some((part) => part.kind === "text" && part.match)).toBe(false);
    expect(wantsAgain.parts.some((part) => part.kind === "text" && part.match)).toBe(true);
  });
});

describe("posterFacts", () => {
  it("joins the major and the graduation year, leaving out what is missing", () => {
    expect(posterFacts({ major: "Computer Science", graduationYear: 2027 })).toBe("Computer Science · Class of 2027");
    expect(posterFacts({ major: "  ", graduationYear: 2027 })).toBe("Class of 2027");
    expect(posterFacts({ major: "Biology", graduationYear: null })).toBe("Biology");
    expect(posterFacts({ major: null, graduationYear: null })).toBe("");
  });
});

describe("resultCountText", () => {
  it("says how many swaps match, and where the search looked", () => {
    expect(resultCountText(2, false, { q: "python", field: "teach" })).toBe("2 skill swaps where someone can teach “python”.");
    expect(resultCountText(1, false, { q: "French", field: "learn" })).toBe("1 skill swap where someone wants to learn “French”.");
    expect(resultCountText(0, false, { q: "50%", field: "teach" })).toBe("No skill swaps where someone can teach “50%”.");
    expect(resultCountText(20, true, { q: "excel", field: "teach" })).toBe("More than 20 skill swaps where someone can teach “excel”.");
  });

  it("says nothing without a search", () => {
    expect(resultCountText(5, false, { q: "", field: "teach" })).toBe("");
  });
});

describe("readNotice", () => {
  it("accepts only the known notices", () => {
    expect(readNotice("posted")).toBe("posted");
    expect(readNotice("deleted")).toBe("deleted");
    expect(readNotice("toString")).toBeNull();
    expect(readNotice(null)).toBeNull();
  });
});
