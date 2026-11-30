/**
 * Dispatched on window after the open conversation is marked read, so the
 * header's unread count refreshes without waiting for a navigation.
 */
export const MESSAGES_READ_EVENT = "campusconnect:messages-read";

/**
 * Dispatched on window when a message is sent or arrives in the open
 * conversation, so the conversation list beside it can update its row
 * (preview, time, order) without asking the server again.
 */
export const MESSAGE_ACTIVITY_EVENT = "campusconnect:message-activity";

export type MessageActivity = {
  conversationId: string;
  /** Who the conversation is with, so a first message can add its row. */
  otherStudent: { id: string; name: string };
  /** The message text; the list shortens it. */
  body: string;
  createdAt: string;
  /** Whether the signed-in student sent it. */
  mine: boolean;
};
