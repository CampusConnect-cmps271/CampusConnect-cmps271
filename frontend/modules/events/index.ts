/**
 * Public API of the events module. Import from "@/modules/events", never
 * from a file inside it.
 *
 * Note: this barrel re-exports server-only code, so a Client Component must
 * not import it. Client Components inside the module import their siblings
 * directly.
 */
export { createEventServerClient } from "./server";
export { getEventDetail, type EventDetail } from "./detail";
export { listPublishedEventCategories, listPublishedEvents, type EventSummary } from "./discovery";
export { default as EventCreateForm } from "./EventCreateForm";
export { default as EventEditForm } from "./EventEditForm";
export { default as EventSaveControls } from "./EventSaveControls";
