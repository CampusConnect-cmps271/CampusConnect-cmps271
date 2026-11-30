import { ListSkeleton } from "@/modules/messaging";

export default function NotificationsLoading() {
  return <ListSkeleton label="Loading your notifications" rows={5} />;
}
