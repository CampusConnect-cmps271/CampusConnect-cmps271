import { X } from "lucide-react";
import { removeCourse } from "../actions";
import { PlannerButton } from "./PlannerButton";
import motion from "./planner.module.css";
import { FOCUS, ICON_TARGET, SMALL_ACTION } from "./styles";

type RemoveCourseConfirmProps = {
  planId: string;
  planCourseId: string;
  code: string;
  /** An icon on the course card, or words in the conflict list. */
  variant: "icon" | "text";
  /** In the conflict list: the conflict this fixes, so the fix can be confirmed. */
  fix?: { key: string; names: string };
};

const NO_MARKER = "cursor-pointer list-none [&::-webkit-details-marker]:hidden";

/**
 * Remove a course, after a confirmation. A disclosure, like "Delete this
 * plan", so it works by keyboard and without JavaScript; the second button
 * does the removing.
 */
export function RemoveCourseConfirm({ planId, planCourseId, code, variant, fix }: RemoveCourseConfirmProps) {
  return (
    <details className={variant === "icon" ? "relative" : "open:basis-full"}>
      <summary
        className={
          variant === "icon"
            ? `${ICON_TARGET} ${NO_MARKER} rounded-md text-[var(--ink-soft)] hover:bg-[var(--maroon-50)] hover:text-[var(--danger)] ${FOCUS}`
            : `${SMALL_ACTION} ${NO_MARKER}`
        }
      >
        {variant === "icon" ? (
          <>
            <X aria-hidden="true" className="h-4 w-4" />
            <span className="sr-only">Remove {code} from this plan</span>
          </>
        ) : (
          <>
            Remove from plan<span className="sr-only"> ({code})</span>
          </>
        )}
      </summary>
      <div
        className={`flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-white p-3 text-sm text-[var(--ink)] ${motion.popIn} ${
          variant === "icon" ? "absolute top-full right-0 z-30 mt-1 w-64 shadow-[var(--shadow-md)]" : "mt-2"
        }`}
      >
        <p>Remove {code} from this plan? Its section and times go too; items you linked to it stay.</p>
        <div data-fix={fix?.key} data-fix-names={fix?.names}>
          <PlannerButton
            action={removeCourse}
            fields={{ planId, planCourseId }}
            variant="danger"
            successMessage={`Removed ${code} from your plan.`}
            className="items-start"
          >
            Remove {code}
          </PlannerButton>
        </div>
      </div>
    </details>
  );
}
