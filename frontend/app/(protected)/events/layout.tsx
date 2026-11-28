
import type { ReactNode } from "react";
import "./events-theme.css";

export default function EventsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="events-light min-h-screen">
      {children}
    </div>
  );
}
