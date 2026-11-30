import type { Metadata } from "next";
import { requireUser } from "@/modules/auth";
import {
  CommunityForm,
  CommunityFrame,
  createCommunity,
  EMPTY_COMMUNITY_FORM,
  findCourseByCode,
} from "@/modules/communities";
import styles from "@/modules/communities/communities-page.module.css";

export const metadata: Metadata = {
  title: "Start a community · CampusConnect",
};

type NewCommunityPageProps = {
  searchParams: Promise<{ course?: string | string[] }>;
};

export default async function NewCommunityPage({ searchParams }: NewCommunityPageProps) {
  await requireUser();
  // "Start the first community for CMPS 271" links here with ?course=CMPS-271.
  const { course: code } = await searchParams;
  const course = typeof code === "string" ? await findCourseByCode(code) : null;
  const initialValues = course
    ? { ...EMPTY_COMMUNITY_FORM, topic: "course", courseId: course.id, courseLabel: `${course.code} · ${course.name}` }
    : EMPTY_COMMUNITY_FORM;

  return (
    <CommunityFrame backHref="/communities" backLabel="Communities">
      <h1 className={styles.heading}>Start a community</h1>
      <div className={`${styles.card} ${styles.formCard}`}>
        <CommunityForm
          action={createCommunity}
          initialValues={initialValues}
          submitLabel="Create community"
          pendingLabel="Creating…"
          cancelHref="/communities"
          suggestExisting
        />
      </div>
    </CommunityFrame>
  );
}
