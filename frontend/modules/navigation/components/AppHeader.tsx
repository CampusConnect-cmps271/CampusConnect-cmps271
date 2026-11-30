import Link from "next/link";
import { LogoutButton, requireUser } from "@/modules/auth";
import { UnreadMessagesBadge, UnreadMessagesDot } from "@/modules/messaging";
import { NotificationBell } from "@/modules/notifications";
import { getHeaderCounts } from "../counts";
import { MENU_UNREAD_ID } from "./menu";
import { NavLinks } from "./NavLinks";

/**
 * The header on every signed-in page: a pill with the wordmark (to the feed),
 * the notification bell, the menu and New post. It scrolls away with the page.
 */
export async function AppHeader() {
  const user = await requireUser();
  const { messages: unread, notifications: unreadNotifications } = await getHeaderCounts();

  return (
    <div data-app-header className="mx-auto w-full max-w-[1040px] px-5 pt-5 min-[601px]:max-[1184px]:pr-[92px] max-[600px]:pl-[14px] max-[600px]:pr-[78px] max-[600px]:pt-3 font-[family-name:var(--font-jakarta),var(--font-plex-arabic),sans-serif] text-[15px] text-[#2B1720]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-full bg-white py-2 pl-[22px] pr-2 max-[600px]:flex-nowrap max-[600px]:gap-1.5 max-[600px]:py-1.5 max-[600px]:pl-4 max-[600px]:pr-1.5 shadow-[0_10px_30px_-18px_rgba(74,20,38,.35)]">
        <nav aria-label="Main" className="flex w-full flex-wrap items-center justify-between gap-3 max-[600px]:flex-nowrap max-[600px]:gap-1.5">
        <Link
          href="/home"
          className="rounded-full font-[family-name:var(--font-fraunces),serif] text-[21px] font-semibold text-[#7A1E36] max-[600px]:text-[17px] focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#C4496A]"
        >
          CampusConnect
        </Link>

        <NavLinks
          messagesBadge={<UnreadMessagesBadge initialCount={unread} />}
          menuIndicator={<UnreadMessagesDot initialCount={unread} describedById={MENU_UNREAD_ID} />}
          notifications={
            <NotificationBell userId={user.id} initialCount={unreadNotifications} />
          }
          logout={
            <LogoutButton className="w-full rounded-xl border border-[var(--border)] px-3 py-2.5 text-center text-sm font-semibold text-[var(--maroon)] transition-colors duration-150 hover:border-[var(--maroon-200)] hover:bg-[var(--maroon-50)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)] disabled:opacity-60" />
          }
        />
        </nav>
      </header>
    </div>
  );
}
