import { BackLink } from "@/modules/navigation/components/BackLink";
import type { Metadata } from "next";
import { requireUser } from "@/modules/auth";
import { availableTerms, beirutToday, listMyPlans, NewPlanForm, PlanList } from "@/modules/planner";
import styles from "@/modules/planner/components/plan.module.css";

export const metadata: Metadata = {
  title: "Semester planner · CampusConnect",
};

export default async function PlannerPage() {
  await requireUser();
  const plans = await listMyPlans();
  const terms = availableTerms(
    plans.map((plan) => plan.term),
    beirutToday(),
  );

  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main className={styles.page}>
        <BackLink href="/home" aria-label="Campus home" title="Campus home" className={styles.backBubble}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </BackLink>

        <div className={styles.intro}>
          <h1 className={styles.heading}>Semester planner</h1>
          <p className={styles.lead}>Open a plan to build your week, or start one for another term.</p>
        </div>

        <section aria-labelledby="my-plans-heading" className="flex flex-col gap-3">
          <h2 id="my-plans-heading" className={styles.sectionHeading}>
            My plans
          </h2>
          {/* The semester cards keep their own colours and font. */}
          <div className={styles.cards}>
            <PlanList plans={plans} />
          </div>
        </section>

        <section aria-labelledby="new-plan-heading" className={styles.card}>
          <h2 id="new-plan-heading" className={styles.sectionHeading}>
            New plan
          </h2>
          <NewPlanForm terms={terms} />
        </section>
      </main>
    </div>
  );
}
