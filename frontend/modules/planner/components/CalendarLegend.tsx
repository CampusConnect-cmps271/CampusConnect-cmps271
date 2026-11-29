import motion from "./planner.module.css";
import { CONFLICT_ICON, CONFLICT_STYLE, KIND_ICON, KIND_STYLE, PREVIEW_ICON, PREVIEW_STYLE, TENTATIVE_ICON, TENTATIVE_STYLE } from "./styles";

/**
 * The key: every kind and status in words and an icon, not colour alone.
 * The calendar shows items and events too; the planner's week only classes,
 * and Preview only while a section is being chosen.
 */
export function CalendarLegend({ planner = false, preview = false }: { planner?: boolean; preview?: boolean }) {
  const swatch = "inline-flex h-5 w-6 shrink-0 items-center justify-center rounded-md border-l-[3px]";
  const ClassIcon = KIND_ICON.class;
  const ItemIcon = KIND_ICON.item;
  const EventIcon = KIND_ICON.event;
  return (
    <div className="flex flex-col gap-1 text-xs text-[var(--ink-soft)]">
      <ul aria-label="Key" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`${swatch} ${KIND_STYLE.class}`}>
            <ClassIcon className="h-3 w-3" />
          </span>
          Class: from AUB&apos;s schedule (Resis)
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`${swatch} ${TENTATIVE_STYLE}`}>
            <TENTATIVE_ICON className="h-3 w-3" />
          </span>
          Tentative, entered by you
        </li>
        {planner ? null : (
          <>
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`${swatch} ${KIND_STYLE.item}`}>
                <ItemIcon className="h-3 w-3" />
              </span>
              Your item
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`${swatch} ${KIND_STYLE.event}`}>
                <EventIcon className="h-3 w-3" />
              </span>
              Event you&apos;re going to
            </li>
          </>
        )}
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`${swatch} border border-[var(--danger)] text-[var(--danger)]`} style={CONFLICT_STYLE}>
            <CONFLICT_ICON className="h-3 w-3" />
          </span>
          Overlap
        </li>
        {preview ? (
          <li className={`flex items-center gap-1.5 ${motion.popIn}`}>
            <span aria-hidden="true" className={`${swatch} ${PREVIEW_STYLE} shadow-none`}>
              <PREVIEW_ICON className="h-3 w-3" />
            </span>
            Preview
          </li>
        ) : null}
      </ul>
      {planner ? null : (
        <p>
          Classes come from semesters you add from the planner. Saved events join once you mark them as going.
          <span className="hidden sm:inline"> Select + or an empty square to add an item.</span>
        </p>
      )}
    </div>
  );
}
