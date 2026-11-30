"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  archiveCommunity,
  followCommunity,
  joinCommunity,
  leaveCommunity,
  unfollowCommunity,
  type CommunityActionState,
} from "../actions";
import type { Membership } from "../types";
import { ButtonForm } from "./MembershipControls";
import { DANGER_BUTTON, PRIMARY_BUTTON, SECONDARY_BUTTON } from "./styles";
import styles from "../communities-page.module.css";

type CommunityControlsProps = {
  communityId: string;
  slug: string;
  name: string;
  membership: Membership;
  /** The owner can edit the details. */
  canEdit: boolean;
  /** The owner, moderators and administrators can archive; the database checks again. */
  canArchive: boolean;
};

/**
 * Where the student stands in an active community, with Join and Follow in
 * view and the rest (Edit details, Unfollow, Leave, Archive) in a three-dot
 * menu. Leaving and archiving ask first.
 */
export function CommunityControls({ communityId, slug, name, membership, canEdit, canArchive }: CommunityControlsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState<"leave" | "archive" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [archiveState, archiveAction, archiving] = useActionState(archiveCommunity, undefined);

  const root = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const archiveConfirmButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  const isMember = membership.role !== null;
  const canLeave = membership.role === "member";
  const hasMenu = canEdit || membership.following || canLeave || canArchive;

  // Escape or a click outside closes the menu; closing a confirmation returns focus to the menu button.
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (confirming === "leave") confirmButton.current?.focus();
    else if (confirming === "archive") archiveConfirmButton.current?.focus();
    else if (wasConfirming.current) menuButton.current?.focus();
    wasConfirming.current = confirming !== null;
  }, [confirming]);

  const report = (state: CommunityActionState) => setMessage(state && !state.ok ? (state.message ?? null) : null);
  const shared = { communityId, slug };
  const afterMenuAction = (state: CommunityActionState) => {
    report(state);
    setMenuOpen(false);
  };

  const standing =
    membership.role === "owner"
      ? "You own this community"
      : membership.role === "member"
        ? "You're a member"
        : membership.following
          ? "You follow this community"
          : null;

  return (
    <div ref={root} className="flex flex-col gap-2">
      {standing ? (
        <p className="text-sm font-bold text-[#2B1720]">
          {standing}
          {isMember ? (membership.following ? " and follow it" : ", not following") : null}.
        </p>
      ) : null}

      <div className="flex flex-wrap items-start gap-2">
        {!isMember ? (
          <ButtonForm {...shared} onResult={report} action={joinCommunity} label="Join" pendingLabel="Joining…" className={PRIMARY_BUTTON} />
        ) : null}
        {!membership.following ? (
          <ButtonForm {...shared} onResult={report} action={followCommunity} label="Follow" pendingLabel="Saving…" className={SECONDARY_BUTTON} />
        ) : null}
      </div>

      {hasMenu ? (
        <div className={styles.menuSlot}>
          <button
            ref={menuButton}
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label="Community options"
            title="Community options"
            className={`${styles.moreButton} ${styles.btn}`}
          >
            ⋯
          </button>
          {menuOpen ? (
            <div className={styles.menu}>
              {canEdit ? (
                <Link href={`/communities/${slug}/edit`} className={`${styles.menuItem} ${styles.btn}`}>
                  Edit details
                </Link>
              ) : null}
              {membership.following ? (
                <ButtonForm
                  {...shared}
                  onResult={afterMenuAction}
                  action={unfollowCommunity}
                  label="Unfollow"
                  pendingLabel="Saving…"
                  className={`${styles.menuItem} ${styles.btn}`}
                />
              ) : null}
              {canLeave ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirming("leave");
                  }}
                  className={`${styles.menuItem} ${styles.btn}`}
                >
                  Leave
                </button>
              ) : null}
              {canArchive ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirming("archive");
                  }}
                  className={`${styles.menuItem} ${styles.menuDanger} ${styles.btn}`}
                >
                  Archive
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {confirming === "leave" ? (
        <div role="group" aria-labelledby={`leave-${communityId}`} className={styles.confirm}>
          <p id={`leave-${communityId}`} className={styles.confirmText}>
            Leave {name}? You&apos;ll stop following it and won&apos;t be able to post in it.
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonForm
              {...shared}
              action={leaveCommunity}
              label="Yes, leave"
              pendingLabel="Leaving…"
              className={DANGER_BUTTON}
              buttonRef={confirmButton}
              onResult={(state) => {
                report(state);
                setConfirming(null);
              }}
            />
            <button type="button" onClick={() => setConfirming(null)} className={SECONDARY_BUTTON}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {confirming === "archive" ? (
        <form action={archiveAction} aria-labelledby={`archive-${communityId}`} className={styles.confirm}>
          <input type="hidden" name="communityId" value={communityId} />
          <input type="hidden" name="slug" value={slug} />
          <p id={`archive-${communityId}`} className={styles.confirmText}>
            Archive {name}? It leaves discovery and takes no new members or posts. Its page and posts stay readable. This can&apos;t be undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <button ref={archiveConfirmButton} type="submit" disabled={archiving} className={DANGER_BUTTON}>
              {archiving ? "Archiving…" : "Yes, archive"}
            </button>
            <button type="button" onClick={() => setConfirming(null)} disabled={archiving} className={SECONDARY_BUTTON}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <p role="status" aria-live="polite" className="text-sm text-[#B42318]">
        {message ?? (archiveState && !archiveState.ok ? archiveState.message : null)}
      </p>
    </div>
  );
}
