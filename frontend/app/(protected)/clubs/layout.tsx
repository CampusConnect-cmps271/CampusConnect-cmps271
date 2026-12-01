/**
 * The club pages sit in the signed-in shell, so they get the app header and
 * background like /home. Text that sets no colour of its own would inherit the
 * body's dark-mode colour from globals.css, light on this light background, so
 * the brand ink is set here. data-warm-page gives the body the same background
 * as the other signed-in pages.
 */
export default function ClubsLayout({ children }: LayoutProps<"/clubs">) {
  return <div data-warm-page className="flex flex-1 flex-col text-[var(--ink)]">{children}</div>;
}
