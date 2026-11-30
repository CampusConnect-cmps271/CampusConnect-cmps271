"use client";

import { Globe } from "lucide-react";
import { useSyncExternalStore } from "react";
import { deviceZoneNote } from "../zone-note";

const noSubscription = () => () => {};
const deviceNote = () => deviceZoneNote(Intl.DateTimeFormat().resolvedOptions().timeZone);

/**
 * "Times are Beirut time.", plus, once the page runs in the browser, a note
 * when the device is set to another zone. The server never guesses the
 * device's zone, so the first render matches the server's.
 */
export function TimeZoneNote() {
  const note = useSyncExternalStore(noSubscription, deviceNote, () => null);
  return (
    <p className="flex items-start gap-1.5 text-xs text-[var(--ink-soft)]">
      <Globe aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
      <span>
        <strong className="font-semibold text-[var(--ink)]">Times are Beirut time.</strong>
        {note ? ` ${note}` : null}
      </span>
    </p>
  );
}
