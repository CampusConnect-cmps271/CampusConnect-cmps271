"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { NOTIFICATIONS_CHANGED_EVENT } from "../events";
import { badgeText, bellLabel } from "../format";
import type { NotificationItem, NotificationSummary } from "../types";
import { NotificationFeedbackLine, NotificationList } from "./NotificationList";
import { useNotificationActions } from "./useNotificationActions";

/** Where the bell re-reads its count and list; see app/api/notifications. */
const SUMMARY_URL = "/api/notifications";

/** Several changes in a burst cause one reload, not one each. */
const RELOAD_DELAY_MS = 300;
const RELOAD_TIMEOUT_MS = 15_000;

// No display here: the phone link and the wider-screen button each set
// their own, so exactly one of them shows. 44px, the team's minimum target.
const BUTTON_CLASS =
  "relative size-11 items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--maroon-50)] hover:text-[var(--ink)] aria-expanded:bg-[var(--maroon-50)] aria-expanded:text-[var(--maroon)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

const MARK_ALL =
  "inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-semibold text-[var(--maroon)] hover:bg-[var(--maroon-50)] disabled:cursor-not-allowed disabled:text-[var(--ink-soft)] disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

const TRY_AGAIN =
  "inline-flex min-h-11 items-center rounded-md px-1 font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

type NotificationBellProps = {
  userId: string;
  /** The unread count the server rendered, or null when it was unavailable. */
  initialCount: number | null;
};

/**
 * The header's bell. The count comes from the server, then stays current
 * through Realtime (the notifications RLS limits the feed to this student's
 * rows). On wider screens it opens a panel with the newest notifications; on
 * phones it links to /notifications.
 */
export function NotificationBell({ userId, initialCount }: NotificationBellProps) {
  const pathname = usePathname();
  const [count, setCount] = useState(initialCount ?? 0);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  // A refresh re-renders the header with a fresh count from the server.
  const [serverCount, setServerCount] = useState(initialCount);
  if (serverCount !== initialCount) {
    setServerCount(initialCount);
    if (initialCount !== null) setCount(initialCount);
  }

  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);
  const reloadRef = useRef<() => void>(() => {});

  // Reuse an active reload and defer changes received while it is in flight.
  useEffect(() => {
    let active: AbortController | null = null;
    let queued = false;
    let cancelled = false;

    async function reload(refreshIfBusy = false) {
      if (cancelled) return;
      if (active) {
        queued ||= refreshIfBusy;
        return;
      }
      const controller = new AbortController();
      active = controller;
      const timeout = setTimeout(() => controller.abort(), RELOAD_TIMEOUT_MS);
      const request = ++requestRef.current;
      try {
        const response = await fetch(SUMMARY_URL, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        const summary = (await response.json()) as NotificationSummary;
        if (cancelled || request !== requestRef.current) return;
        setCount(summary.unreadCount);
        setItems(summary.items);
        setFailed(false);
      } catch {
        if (!cancelled && request === requestRef.current) setFailed(true);
      } finally {
        clearTimeout(timeout);
        active = null;
        if (queued) {
          queued = false;
          void reload();
        }
      }
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(true), RELOAD_DELAY_MS);
    };
    reloadRef.current = () => void reload();

    window.addEventListener("focus", schedule);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, schedule);

    // Inserts and updates only: deletes are retention and carry nothing new.
    // A fresh topic per mount, since the client reuses same-named channels.
    const supabase = createClient();
    const filter = `recipient_id=eq.${userId}`;
    const channel = supabase
      .channel(`notifications:${userId}:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter }, schedule)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "notifications", filter }, schedule);

    void supabase.realtime.setAuth().then(() => {
      if (!cancelled) channel.subscribe();
    });

    return () => {
      cancelled = true;
      active?.abort();
      clearTimeout(timer);
      window.removeEventListener("focus", schedule);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, schedule);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  // The panel closes on navigation.
  const [panelPath, setPanelPath] = useState(pathname);
  if (panelPath !== pathname) {
    setPanelPath(pathname);
    setOpen(false);
  }

  // Escape closes the panel and returns focus to the bell; so does a click
  // outside it (focus then stays where the click went).
  useEffect(() => {
    if (!open) return;

    panelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  function toggle() {
    if (!open) reloadRef.current();
    setOpen(!open);
  }

  // Opening one or marking all waits for the server. A reload already in
  // flight predates the change, so it is discarded; the change event then
  // schedules a fresh one.
  const { open: openItem, markAll, openingId, pending, feedback } = useNotificationActions({
    unread: count,
    onRead: (id) => {
      requestRef.current += 1;
      setCount((current) => (id === null ? 0 : Math.max(0, current - 1)));
      setItems((current) => current?.map((item: NotificationItem) => (id === null || item.id === id ? { ...item, read: true } : item)) ?? null);
    },
    onNavigate: () => setOpen(false),
  });

  const badge = badgeText(count);
  const icon = (
    <>
      <Bell aria-hidden="true" className="size-5" />
      {badge ? (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[var(--maroon)] px-1 text-center text-[11px] font-semibold leading-5 text-white"
        >
          {badge}
        </span>
      ) : null}
    </>
  );

  return (
    <div className="relative">
      <Link href="/notifications" aria-label={bellLabel(count)} className={`${BUTTON_CLASS} inline-flex sm:hidden`}>
        {icon}
      </Link>

      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={bellLabel(count)}
        aria-expanded={open}
        aria-controls="notifications-panel"
        className={`${BUTTON_CLASS} hidden sm:inline-flex`}
      >
        {icon}
      </button>

      {open ? (
        <div
          ref={panelRef}
          id="notifications-panel"
          role="dialog"
          aria-labelledby="notifications-panel-heading"
          tabIndex={-1}
          className="absolute right-0 top-full z-50 mt-2 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[var(--border)] bg-white text-[var(--ink)] shadow-[var(--shadow-md)] focus:outline-none"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-1 pr-2 pl-4">
            <h2 id="notifications-panel-heading" className="text-sm font-semibold">
              Notifications
            </h2>
            <button type="button" onClick={markAll} disabled={count === 0 || pending} className={MARK_ALL}>
              Mark all as read
            </button>
          </div>

          <NotificationFeedbackLine feedback={feedback} />

          <div className="max-h-[60vh] overflow-y-auto">
            {items === null && failed ? (
              <p role="alert" className="flex flex-wrap items-center justify-center gap-x-2 px-4 py-6 text-center text-sm text-[var(--danger)]">
                Notifications are unavailable right now.
                <button type="button" onClick={() => reloadRef.current()} className={TRY_AGAIN}>
                  Try again
                </button>
              </p>
            ) : items === null ? (
              <p className="px-4 py-6 text-center text-sm text-[var(--ink-soft)]" role="status">
                Loading…
              </p>
            ) : (
              <NotificationList items={items} onOpen={openItem} openingId={openingId} now={new Date()} />
            )}
          </div>

          <div className="border-t border-[var(--border)] px-4 py-1 text-center">
            <Link
              href="/notifications"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--maroon)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
            >
              See all notifications
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
