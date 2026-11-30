import { BackLink } from "@/modules/navigation/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import {
  getEventDetail,
  type EventDetail,
} from "@/modules/events";
import { EventSaveControls } from "@/modules/events";
import { EventGoingControl } from "@/modules/planner";
import { CATEGORY_TONES } from "@/modules/posts";
import styles from "@/modules/events/events-page.module.css";

type PageProps = {
  params: Promise<{ id: string }>;
};

function formatEventDate(value: string | null | undefined) {
  if (!value) return "Date to be announced";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date to be announced";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Beirut",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h12",
  }).format(date);
}

function safeRegistrationUrl(value: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" ||
      !url.hostname ||
      url.username ||
      url.password ||
      /\s/.test(value)
    ) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

function BackBubble({ href, label }: { href: string; label: string }) {
  return (
    <BackLink href={href} aria-label={label} title={label} className={styles.backBubble}>
      <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
    </BackLink>
  );
}

function EventStatus({
  status,
}: {
  status: EventDetail["status"];
}) {
  return (
    <span className={`${styles.chip} ${styles[status]}`}>
      {status === "published"
        ? "Published"
        : status === "draft"
          ? "Draft"
          : "Cancelled"}
    </span>
  );
}

function EventInformation({
  event,
}: {
  event: EventDetail;
}) {
  const information = [
    {
      label: "Start Date and Time",
      value: formatEventDate(event.starts_at),
    },
    {
      label: "End Date and Time",
      value: formatEventDate(event.ends_at),
    },
    {
      label: "Timezone",
      value: event.timezone?.trim() || "Asia/Beirut",
    },
    {
      label: "Location",
      value: event.location?.trim() || "Location to be announced",
    },
    {
      label: "Category",
      value: event.category?.trim() || "Uncategorized",
    },
    {
      label: "Organizer",
      value: event.organizer_display_name?.trim() || "Organizer not specified",
    },
  ];

  return (
    <section
      aria-labelledby="event-information-heading"
      className={styles.sheet}
    >
      <h2 id="event-information-heading" className={styles.sheetTitle}>
        Event Information
      </h2>

      <dl className={styles.info}>
        {information.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>

      {event.club_name && (
        <dl className={styles.club}>
          <dt>Club or Organization</dt>
          <dd>{event.club_name}</dd>
        </dl>
      )}
    </section>
  );
}

function RegistrationSection({
  event,
}: {
  event: EventDetail;
}) {
  const registrationUrl = safeRegistrationUrl(
    event.registration_url,
  );

  return (
    <section
      aria-labelledby="registration-heading"
      className={styles.sheet}
    >
      <h2 id="registration-heading" className={styles.sheetTitle}>
        Registration
      </h2>

      {event.status === "cancelled" ? (
        <p className={styles.sheetText}>
          This event has been cancelled. Registration
          is no longer available through this page.
        </p>
      ) : event.status === "draft" ? (
        <p className={styles.sheetText}>
          This event is still a draft. Registration
          information is not publicly available.
        </p>
      ) : registrationUrl ? (
        <>
          <a
            href={registrationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.pill} ${styles.primary} ${styles.btn} ${styles.sticky}`}
          >
            Open Registration Website
            <ArrowUpRight size={18} strokeWidth={1.8} aria-hidden="true" />
          </a>

          <p className={styles.small}>
            Opens in a new tab. CampusConnect does not process event registrations.
          </p>
        </>
      ) : (
        <p className={styles.sheetText}>
          No online registration link has been
          provided for this event. Contact the
          organizer if you need more information.
        </p>
      )}
    </section>
  );
}

async function SavedEventSection({
  event,
}: {
  event: EventDetail;
}) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data, error } = await supabase
    .from("saved_events")
    .select(
      "event_id, reminder_enabled, reminder_minutes_before",
    )
    .eq("student_id", user.id)
    .eq("event_id", event.id)
    .maybeSingle();

  if (error) {
    return (
      <section role="alert" className={styles.notice}>
        <h2>Save This Event</h2>
        <p>
          Saved event preferences are temporarily
          unavailable. Please reload the page.
        </p>
      </section>
    );
  }

  return (
    <EventSaveControls
      key={event.id}
      eventId={event.id}
      initiallySaved={Boolean(data)}
      initiallyEnabled={
        data?.reminder_enabled ?? true
      }
      initiallyMinutes={
        data?.reminder_minutes_before ?? 60
      }
      canSave={event.status === "published"}
    />
  );
}

export default async function EventDetailsPage({
  params,
}: PageProps) {
  const { id } = await params;
  const result = await getEventDetail(id);

  if (!result.success) {
    if (
      result.reason === "invalid_id" ||
      result.reason === "not_found"
    ) {
      notFound();
    }

    return (
      <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
        <main id="main-content" className={`${styles.page} ${styles.narrow}`}>
          <BackBubble href="/events" label="Back to events" />
          <section role="alert" className={styles.notice}>
            <h1 className={styles.sheetTitle}>
              {result.reason === "unauthenticated"
                ? "Sign In Required"
                : "Could Not Load Event"}
            </h1>
            <p>{result.message}</p>
          </section>
        </main>
      </div>
    );
  }

  const event = result.event;
  const cancelled = event.status === "cancelled";
  const tone = CATEGORY_TONES[event.category];

  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main id="main-content" className={`${styles.page} ${styles.narrow}`}>
        <BackBubble href="/events" label="Back to campus events" />

        <header className="flex flex-col gap-2">
          <div className={styles.chips}>
            <EventStatus status={event.status} />
            <span
              className={styles.chip}
              style={{ background: tone?.card ?? "#F6E9EA", color: tone?.tagInk ?? "#2B1720" }}
            >
              {event.category?.trim() || "Uncategorized"}
            </span>
          </div>

          <h1 className={styles.heading}>{event.title}</h1>

          <p className={styles.organizer}>
            Organized by <strong>{event.organizer_display_name}</strong>
          </p>

          {event.is_owner && (
            <Link
              href={`/events/${event.id}/edit`}
              className={`${styles.pill} ${styles.soft} ${styles.btn} ${styles.sticky}`}
            >
              Manage This Event
            </Link>
          )}
        </header>

        {cancelled && (
          <section
            role="status"
            aria-label="Event cancellation notice"
            className={styles.notice}
          >
            <h2>Event Cancelled</h2>
            <p>
              This event has been cancelled by its
              organizer. The information below is
              retained for reference only.
            </p>
          </section>
        )}

        <section
          aria-labelledby="event-description-heading"
          className={styles.sheet}
        >
          <h2 id="event-description-heading" className={styles.sheetTitle}>
            About This Event
          </h2>

          <p className={styles.description}>
            {event.description ||
              "No detailed description has been provided."}
          </p>
        </section>

        <EventInformation event={event} />

        <div className={styles.cardWrap}>
          <SavedEventSection event={event} />
        </div>

        <div className={styles.cardWrap}>
          <EventGoingControl eventId={event.id} cancelled={cancelled} />
        </div>

        <RegistrationSection event={event} />
      </main>
    </div>
  );
}
