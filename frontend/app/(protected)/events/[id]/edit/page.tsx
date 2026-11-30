
import { BackLink } from "@/modules/navigation/components/BackLink";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";

import EventEditForm from "@/modules/events/EventEditForm";
import { createEventServerClient } from "@/modules/events/server";
import styles from "@/modules/events/events-page.module.css";

type PageProps = {
  params: Promise<{
    id: string;
  }>;
};

type EditableEvent = {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  location: string;
  category: string;
  status: string;
  registration_url: string | null;
  club_name: string | null;
  revision: number;
  organizer_id: string;
};

export default async function EditEventPage({
  params,
}: PageProps) {
  const { id } = await params;

  const supabase = await createEventServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    notFound();
  }

  const { data: canManage, error: permissionError } =
    await supabase.rpc("can_manage_events");

  if (permissionError || canManage !== true) {
    notFound();
  }

  const { data, error } = await supabase
    .from("events")
    .select(
      "id, organizer_id, title, description, starts_at, ends_at, timezone, location, category, status, registration_url, club_name, revision",
    )
    .eq("id", id)
    .eq("organizer_id", user.id)
    .maybeSingle();

  if (error || !data) {
    notFound();
  }

  const event = data as EditableEvent;

  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main className={`${styles.page} ${styles.narrow}`}>
        <BackLink href="/events/manage" aria-label="Back to my events" title="Back to my events" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        <div className={styles.titleRowFlex}>
          <h1 className={styles.heading}>Edit Event</h1>
          <span
            className={`${styles.chip} ${
              event.status === "published"
                ? styles.published
                : event.status === "cancelled"
                  ? styles.cancelled
                  : styles.draft
            }`}
          >
            <span className="sr-only">Current status: </span>
            <span className="capitalize">{event.status}</span>
          </span>
        </div>

        <div className={`${styles.sheet} ${styles.formScope}`}>
          <EventEditForm event={event} />
        </div>
      </main>
    </div>
  );
}
