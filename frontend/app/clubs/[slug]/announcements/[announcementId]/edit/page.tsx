import { BackLink } from "@/modules/navigation/client";
import { notFound } from "next/navigation";
import {
  getClubAccess,
  getClubAnnouncement,
  getClubBySlug,
  AnnouncementForm,
} from "@/modules/clubs";

export default async function EditAnnouncementPage({ params }: { params: Promise<{ slug: string; announcementId: string }> }) {
  const { slug, announcementId } = await params; const club = await getClubBySlug(slug); if (!club) notFound();
  const [announcement, access] = await Promise.all([getClubAnnouncement(club.id, announcementId), getClubAccess(club.id)]);
  if (!announcement || !access.canManage || announcement.status === "removed" || club.verification_status !== "verified") notFound();
  return <main id="main-content" className="mx-auto max-w-3xl px-4 py-10"><BackLink href={`/clubs/${slug}/announcements/${announcementId}`} className="text-sm font-semibold text-[var(--maroon)]">← Announcement</BackLink><h1 className="my-7 text-3xl font-bold">Edit announcement</h1><AnnouncementForm club={club} announcement={announcement} /></main>;
}
