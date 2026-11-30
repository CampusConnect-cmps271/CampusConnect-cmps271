"use client";

import Form from "next/form";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { parseBoardSearch, SEARCH_TERM_LENGTH, type SearchField } from "../search";
import { CARD, CHOICE, FIELD, SECONDARY_BUTTON } from "./styles";

const FIELDS: Array<{ value: SearchField; label: string }> = [
  { value: "teach", label: "Who can teach" },
  { value: "learn", label: "Who wants to learn" },
];

/**
 * The board's search: a skill, and whether to look in what students can
 * teach or want to learn. It lives in the board's layout, so a search keeps
 * focus where it was while the results load; choosing the other box searches
 * again at once. The URL is the state: ?q=python&in=learn.
 */
export function SkillSwapSearch() {
  const params = useSearchParams();
  const current = parseBoardSearch({ q: params.get("q") ?? undefined, in: params.get("in") ?? undefined });
  const [q, setQ] = useState(current.q);
  const [field, setField] = useState<SearchField>(current.field);

  // "Clear search" and Back change the URL: show what it now says.
  const urlKey = `${current.field}:${current.q}`;
  const [shown, setShown] = useState(urlKey);
  if (shown !== urlKey) {
    setShown(urlKey);
    setQ(current.q);
    setField(current.field);
  }

  return (
    <Form action="/skillswap" role="search" aria-label="Search skill swaps" className={`flex flex-col gap-3 p-4 ${CARD}`}>
      <label htmlFor="skillswap-q" className="text-sm font-semibold text-[var(--ink)]">
        Search
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="skillswap-q"
          name="q"
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          maxLength={SEARCH_TERM_LENGTH}
          placeholder="A skill, e.g. Python, French, guitar"
          className={`flex-1 ${FIELD}`}
        />
        <button type="submit" className={SECONDARY_BUTTON}>
          Search
        </button>
      </div>

      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="sr-only">Search in</legend>
        {FIELDS.map((option) => (
          <label key={option.value} className={CHOICE}>
            <input
              type="radio"
              name="in"
              value={option.value}
              checked={field === option.value}
              onChange={(event) => {
                setField(option.value);
                if (q.trim()) event.currentTarget.form?.requestSubmit();
              }}
              className="size-4 accent-[var(--maroon)]"
            />
            {option.label}
          </label>
        ))}
      </fieldset>
    </Form>
  );
}
