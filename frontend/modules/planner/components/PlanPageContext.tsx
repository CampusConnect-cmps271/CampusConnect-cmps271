"use client";

import { CircleCheck } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PlanItem } from "../types";
import { ItemDialog, type ItemCourseOption, type ItemDateRange, type ItemDialogTarget } from "./ItemForms";
import motion from "./planner.module.css";
import { FOCUS, SMALL_ACTION } from "./styles";

/**
 * What the calendar is highlighting: one chosen section, or every time of a
 * course. `groups` are CalendarEntry.group values; `key` says which control
 * turned it on, so that control shows as pressed.
 */
export type Highlight = { key: string; label: string; groups: readonly string[] };

type PlanPageContextValue = {
  /** Opens the item dialog for a new item on a date (and at a time). */
  openAdd: (date: string, start: number | null) => void;
  /** Opens the item dialog for one of the plan's items. */
  openEdit: (itemId: string) => void;
  /** Whether items may use this date. */
  usable: (date: string) => boolean;
  /**
   * Shows and announces a message on the page. When `trigger` leaves the page
   * (its card was removed), focus moves to the message instead of the body.
   */
  announce: (message: string, trigger?: Element | null) => void;
  /** The section or course lit up on the calendar, if any. */
  highlight: Highlight | null;
  /** Lights up a section or course, or turns it off when it is already lit. */
  toggleHighlight: (next: Highlight) => void;
  clearHighlight: () => void;
};

const PlanPageContext = createContext<PlanPageContextValue | null>(null);

/** The plan page's shared state; null outside a plan page (an event page's Going button). */
export function usePlanPage(): PlanPageContextValue | null {
  return useContext(PlanPageContext);
}

type Announcement = { id: number; text: string; trigger: Element | null };

/**
 * Everything on one plan page that must outlive a re-render: the item dialog
 * (opened from the week, Today and the conflict list) and the status line.
 */
export function PlanPageProvider({
  planId,
  items,
  courses,
  dateRange,
  children,
}: {
  planId: string;
  items: readonly PlanItem[];
  courses: readonly ItemCourseOption[];
  dateRange: ItemDateRange;
  children: ReactNode;
}) {
  const [target, setTarget] = useState<ItemDialogTarget | null>(null);
  const [openCount, setOpenCount] = useState(0);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const dismissAnnouncement = useCallback(() => setAnnouncement(null), []);

  // Escape clears the highlight, unless a dialog is open (Escape closes that instead).
  useEffect(() => {
    if (!highlight) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) setHighlight(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [highlight]);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const open = useCallback((next: ItemDialogTarget) => {
    setOpenCount((count) => count + 1);
    setTarget(next);
  }, []);

  const value = useMemo<PlanPageContextValue>(
    () => ({
      openAdd: (date, start) => open({ mode: "add", date, start }),
      openEdit: (itemId) => {
        const item = itemsRef.current.find((candidate) => candidate.id === itemId);
        if (item) open({ mode: "edit", item });
      },
      usable: (date) => date >= dateRange.first && date <= dateRange.last,
      announce: (text, trigger = null) => setAnnouncement((current) => ({ id: (current?.id ?? 0) + 1, text, trigger })),
      highlight,
      toggleHighlight: (next) => setHighlight((current) => (current?.key === next.key ? null : next)),
      clearHighlight: () => setHighlight(null),
    }),
    [open, dateRange.first, dateRange.last, highlight],
  );

  return (
    <PlanPageContext.Provider value={value}>
      <PlannerStatus announcement={announcement} onDismiss={dismissAnnouncement} />
      {children}
      <ItemDialog
        target={target}
        openCount={openCount}
        onClose={() => setTarget(null)}
        onSaved={(message) => value.announce(message)}
        planId={planId}
        courses={courses}
        dateRange={dateRange}
      />
    </PlanPageContext.Provider>
  );
}

/**
 * The page's status line: success messages after adding, removing and
 * editing, announced politely. If the control that acted is gone once the
 * page re-renders, focus moves here so keyboard users aren't left on the body.
 */
function PlannerStatus({ announcement, onDismiss }: { announcement: Announcement | null; onDismiss: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!announcement?.trigger) return;
    const trigger = announcement.trigger;
    let tries = 0;
    // The re-render that removes the trigger can land a moment after the action returns.
    const timer = window.setInterval(() => {
      tries += 1;
      const lost = !trigger.isConnected && (document.activeElement === null || document.activeElement === document.body);
      if (lost) ref.current?.focus();
      if (lost || trigger.isConnected === false || tries > 40) window.clearInterval(timer);
    }, 50);
    return () => window.clearInterval(timer);
  }, [announcement]);

  // Messages step aside after a while, but never while the student is on them (focus or pointer).
  useEffect(() => {
    if (!announcement) return;
    const element = ref.current;
    const timer = window.setInterval(() => {
      const busy = element?.matches(":hover") || element?.contains(document.activeElement);
      if (!busy) onDismiss();
    }, 6_000);
    return () => window.clearInterval(timer);
  }, [announcement, onDismiss]);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="status"
      aria-live="polite"
      // Always rendered, so screen readers know the live region before anything is put in it.
      className={`fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md sm:inset-x-auto sm:right-4 sm:left-auto ${FOCUS}`}
    >
      {announcement ? (
        <div
          key={announcement.id}
          className={`flex items-center gap-2 rounded-xl border border-[var(--success)] bg-[var(--success-50)] py-1 pr-1 pl-3 text-sm text-[var(--ink)] shadow-[var(--shadow-md)] ${motion.popIn}`}
        >
          <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--success)]" />
          <p className="min-w-0 flex-1">{announcement.text}</p>
          <button type="button" onClick={onDismiss} className={`${SMALL_ACTION} border-transparent bg-transparent`}>
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** "Edit times" in the conflict list: opens the item in the calendar's dialog, in place. */
export function EditItemButton({ itemId, children, className }: { itemId: string; children: ReactNode; className: string }) {
  const page = usePlanPage();
  return (
    <button type="button" onClick={() => page?.openEdit(itemId)} className={className}>
      {children}
    </button>
  );
}
