"use client";

import { useEffect, useState } from "react";

/** Scrolling this far down shows the button. */
const SHOW_AFTER_PX = 600;

/**
 * A round button, bottom right, that returns to the top of the page. It only
 * exists once the page has been scrolled down, so it is never a tab stop at the top.
 */
export function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // setState with an unchanged value renders nothing, so this is cheap per scroll event.
    const onScroll = () => setVisible(window.scrollY > SHOW_AFTER_PX);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Back to top"
      title="Back to top"
      onClick={() => {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      }}
      className="fixed bottom-5 right-5 z-30 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#7A1E36] text-white shadow-[0_10px_30px_-12px_rgba(74,20,38,.5)] transition-transform duration-[180ms] ease-in-out hover:-translate-y-0.5 motion-reduce:transition-none focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#C4496A] max-[600px]:bottom-4 max-[600px]:right-[14px]"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
    </button>
  );
}
