/**
 * A small record of the pages this tab has been to, so a back button can go
 * to the page the student actually came from. It follows the browser's own
 * Back and Forward: a URL that is the one just before or after the current
 * one moves along the record, anything else is a new page. It lives in
 * sessionStorage, so it survives a reload but not a new tab.
 */
const KEY = "cc-nav-history";
const MAX_PAGES = 50;

type Record = { pages: string[]; index: number };

function read(): Record {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Record | null;
    if (parsed && Array.isArray(parsed.pages) && Number.isInteger(parsed.index)) return parsed;
  } catch {
    // Storage can be unavailable or hold something else; start again.
  }
  return { pages: [], index: -1 };
}

function write(record: Record) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    // Without storage the back button simply uses its fallback address.
  }
}

/** Notes that the tab is now on this address (path and query, no hash). */
export function recordNavigation(url: string) {
  const record = read();
  if (record.pages[record.index] === url) return;
  if (record.index > 0 && record.pages[record.index - 1] === url) record.index -= 1;
  else if (record.pages[record.index + 1] === url) record.index += 1;
  else {
    record.pages = [...record.pages.slice(0, record.index + 1), url];
    if (record.pages.length > MAX_PAGES) record.pages = record.pages.slice(-MAX_PAGES);
    record.index = record.pages.length - 1;
  }
  write(record);
}

/** Whether there is an earlier page in this tab to go back to. */
export function canGoBack(): boolean {
  return read().index > 0;
}
