import { BackLink } from "@/modules/navigation/components/BackLink";
import Link from "next/link";
import { ArrowLeft, CalendarDays, MapPin, Plus } from "lucide-react";
import { createEventServerClient } from "@/modules/events/server";
import styles from "@/modules/events/events-page.module.css";

type ManagedEvent = {
  id: string;
  title: string;
  location: string;
  starts_at: string;
  status: string;
  revision: number;
};

function formatEventDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Beirut",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main className={`${styles.page} ${styles.narrow}`}>
        <BackLink href="/events" aria-label="Campus events" title="Campus events" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>
        {children}
      </main>
    </div>
  );
}

export default async function ManageEventsPage() {
  const supabase = await createEventServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <Frame>
        <h1 className={styles.heading}>My Events</h1>
        <p className={styles.sheetText}>
          Please sign in to manage your events.
        </p>
      </Frame>
    );
  }

  const { data: canManage, error: permissionError } =
    await supabase.rpc("can_manage_events");

  if (permissionError || canManage !== true) {
    return (
      <Frame>
        <h1 className={styles.heading}>My Events</h1>
        <p className={styles.sheetText}>
          Your account does not have permission to
          manage events.
        </p>
      </Frame>
    );
  }

  const { data, error } = await supabase
    .from("events")
    .select(
      "id, title, location, starts_at, status, revision",
    )
    .eq("organizer_id", user.id)
    .order("starts_at", { ascending: false })
    .limit(100);

  const events = (data ?? []) as ManagedEvent[];

  return (
    <Frame>
      <div className={styles.titleRowFlex}>
        <h1 className={styles.heading}>My Events</h1>

        <Link href="/events/new" className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
          <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
          Create Event
        </Link>
      </div>

      {error && (
        <p role="alert" className={styles.sheetText} style={{ color: "#B42318" }}>
          Could not load your events.
        </p>
      )}

      {!error && events.length === 0 && (
        <div className={styles.empty}>
          <h2 className={styles.emptyTitle}>No events yet</h2>
          <p className={styles.emptyText}>Your created events will appear here.</p>
          <Link href="/events/new" className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
            Create your first event
          </Link>
        </div>
      )}

      <div className={styles.rows}>
        {events.map((event) => (
          <article key={event.id} className={styles.row}>
            <div className={styles.rowMain}>
              <h2 className={styles.rowTitle}>{event.title}</h2>

              <ul className={styles.facts}>
                <li>
                  <CalendarDays size={15} strokeWidth={1.8} aria-hidden="true" />
                  <span>{formatEventDate(event.starts_at)}</span>
                </li>
                <li>
                  <MapPin size={15} strokeWidth={1.8} aria-hidden="true" />
                  <span>{event.location}</span>
                </li>
              </ul>

              <div className={styles.chips}>
                <span
                  className={`${styles.chip} ${
                    event.status === "published"
                      ? styles.published
                      : event.status === "cancelled"
                        ? styles.cancelled
                        : styles.draft
                  }`}
                >
                  <span className="sr-only">Status: </span>
                  <span className="capitalize">{event.status}</span>
                </span>
                <span className={styles.small}>Revision {event.revision}</span>
              </div>
            </div>

            {event.status !== "cancelled" ? (
              <Link
                href={`/events/${event.id}/edit`}
                className={`${styles.pill} ${styles.soft} ${styles.btn}`}
              >
                Edit Event
              </Link>
            ) : (
              <span className={styles.small}>Cancelled</span>
            )}
          </article>
        ))}
      </div>
    </Frame>
  );
}
