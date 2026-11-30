import { BackLink } from "@/modules/navigation/client";
import Link from "next/link";
import { requireUser } from "@/modules/auth";
import { ArrowLeft, ArrowRight, CalendarDays, Clock, MapPin, Search } from "lucide-react";

import {
  listPublishedEvents,
  listPublishedEventCategories,
  type EventSummary,
} from "@/modules/events";
import { CATEGORY_TONES } from "@/modules/posts";
import styles from "@/modules/events/events-page.module.css";

type SearchParams = {
  category?: string | string[];
  startDate?: string | string[];
  endDate?: string | string[];
  includePast?: string | string[];
  page?: string | string[];
};

type PageProps = {
  searchParams: Promise<SearchParams>;
};

function getValue(
  value: string | string[] | undefined,
): string {
  return typeof value === "string" ? value : "";
}

const eventDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Beirut",
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDate(value: string | null | undefined): string {
  if (!value) return "Date to be announced";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date to be announced";
  return eventDateFormatter.format(date);
}

function getPageNumber(value: string): number {
  if (!/^[1-9]\d*$/.test(value)) {
    return 1;
  }

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) ? parsed : 1;
}

function makePageUrl(
  params: {
    category: string;
    startDate: string;
    endDate: string;
    includePast: boolean;
  },
  page: number,
) {
  const query = new URLSearchParams();

  if (params.category) {
    query.set("category", params.category);
  }

  if (params.startDate) {
    query.set("startDate", params.startDate);
  }

  if (params.endDate) {
    query.set("endDate", params.endDate);
  }

  if (params.includePast) {
    query.set("includePast", "true");
  }

  if (page > 1) {
    query.set("page", String(page));
  }

  const suffix = query.toString();

  return suffix ? `/events?${suffix}` : "/events";
}

// Event categories are free text, so a category without its own colour gets one
// of the palette colours, the same one every time.
const TONE_LIST = Object.values(CATEGORY_TONES);

function toneFor(category: string) {
  const known = CATEGORY_TONES[category];
  if (known) return known;
  let hash = 0;
  for (const character of category) hash = (hash * 31 + character.charCodeAt(0)) % 997;
  return TONE_LIST[hash % TONE_LIST.length];
}

function EventCard({ event }: { event: EventSummary }) {
  const tone = toneFor(event.category);

  return (
    <li className={styles.card} style={{ background: tone.card }}>
      <div className={styles.cardTop}>
        <span className={styles.tag} style={{ color: tone.tagInk }}>
          {event.category}
        </span>

        <h2 className={styles.title}>
          <Link prefetch={false} href={`/events/${event.id}`}>{event.title}</Link>
        </h2>

        <ul className={styles.facts}>
          <li>
            <CalendarDays size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>
              <span className="sr-only">Starts </span>
              {formatDate(event.starts_at)}
            </span>
          </li>
          <li>
            <Clock size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>
              <span className="sr-only">Ends </span>
              {formatDate(event.ends_at)}
            </span>
          </li>
          <li>
            <MapPin size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>
              <span className="sr-only">Location </span>
              {event.location?.trim() || "Location to be announced"}
            </span>
          </li>
        </ul>

        <p className={styles.about}>
          {event.description?.trim() ||
            "No additional description available."}
        </p>
      </div>

      <Link
        prefetch={false}
        href={`/events/${event.id}`}
        className={`${styles.open} ${styles.btn}`}
        aria-label={`View details for ${event.title}`}
        title="View details"
      >
        <ArrowRight size={18} strokeWidth={1.8} aria-hidden="true" />
      </Link>
    </li>
  );
}

export default async function EventsPage({
  searchParams,
}: PageProps) {
  // Redirect outside the optional discovery error UI.
  await requireUser();
  const search = await searchParams;

  const category = getValue(search.category).trim();
  const startDate = getValue(search.startDate);
  const endDate = getValue(search.endDate);
  const includePast =
    getValue(search.includePast) === "true";
  const page = getPageNumber(getValue(search.page));

  let result: Awaited<
    ReturnType<typeof listPublishedEvents>
  > | null = null;

  let categories: string[] = [];
  let errorMessage = "";

  try {
    [result, categories] = await Promise.all([
      listPublishedEvents({
        category: category || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        includePast,
        page,
      }),
      listPublishedEventCategories(),
    ]);
  } catch (error) {
    errorMessage =
      error instanceof Error
        ? error.message
        : "Could not load events.";
  }

  // Preserve an existing URL category even if no
  // currently published event uses it.
  const categoryOptions =
    category && !categories.includes(category)
      ? [category, ...categories]
      : categories;

  const currentFilters = {
    category,
    startDate,
    endDate,
    includePast,
  };

  const activeFilters =
    Boolean(category) ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    includePast;

  return (
    <div className={styles.root} data-warm-page data-event-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <BackLink href="/home" aria-label="Campus home" title="Campus home" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        <h1 className={styles.heading}>Campus Events</h1>

        <section aria-labelledby="event-filters-heading">
          <h2 id="event-filters-heading" className="sr-only">
            Filter Events
          </h2>

          <form
            method="get"
            action="/events"
            className={styles.filters}
          >
            <label htmlFor="event-category" className={styles.field}>
              Category
              <select
                id="event-category"
                name="category"
                defaultValue={category}
                className={styles.input}
              >
                <option value="">All Categories</option>
                {categoryOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="event-start-date" className={styles.field}>
              From Date
              <input
                id="event-start-date"
                name="startDate"
                type="date"
                defaultValue={startDate}
                className={styles.input}
              />
            </label>

            <label htmlFor="event-end-date" className={styles.field}>
              To Date
              <input
                id="event-end-date"
                name="endDate"
                type="date"
                min={startDate || undefined}
                defaultValue={endDate}
                className={styles.input}
              />
            </label>

            <label className={styles.past}>
              <input
                type="checkbox"
                name="includePast"
                value="true"
                defaultChecked={includePast}
              />
              Include past events
            </label>

            <button
              type="submit"
              aria-label="Apply Filters"
              title="Apply filters"
              className={`${styles.pill} ${styles.apply} ${styles.btn}`}
            >
              <Search size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>

            {activeFilters && (
              <Link href="/events" className={`${styles.pill} ${styles.ghost} ${styles.btn}`}>
                Clear
              </Link>
            )}
          </form>
        </section>

        {errorMessage ? (
          <section role="alert" className={styles.alert}>
            <h2>Unable to load events</h2>
            <p>{errorMessage}</p>
            <Link href="/events" className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
              Return to all events
            </Link>
          </section>
        ) : result && result.events.length === 0 ? (
          <section aria-live="polite" className={styles.empty}>
            <h2 className={styles.emptyTitle}>No events found</h2>
            <p className={styles.emptyText}>
              {page > 1
                ? "There are no events on this page."
                : activeFilters
                  ? "No events match your current filters."
                  : "There are no upcoming published events."}
            </p>
            <Link href="/events" className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
              View all upcoming events
            </Link>
          </section>
        ) : result ? (
          <section aria-labelledby="event-results-heading">
            <h2 id="event-results-heading" className="sr-only">
              Available Events
            </h2>

            <ul className={styles.grid}>
              {result.events.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </ul>

            {(page > 1 || result.hasMore) && (
              <nav aria-label="Event pages" className={`${styles.pages} mt-3`}>
                {page > 1 ? (
                  <Link
                    href={makePageUrl(currentFilters, page - 1)}
                    className={`${styles.pill} ${styles.soft} ${styles.btn}`}
                  >
                    Previous
                  </Link>
                ) : (
                  <span />
                )}

                {result.hasMore ? (
                  <Link
                    href={makePageUrl(currentFilters, result.nextPage ?? page + 1)}
                    className={`${styles.pill} ${styles.soft} ${styles.btn}`}
                  >
                    Next
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
          </section>
        ) : null}
      </main>
    </div>
  );
}
