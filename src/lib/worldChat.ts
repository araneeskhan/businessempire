import { callWorld } from './world';
import type { ChatReportReason, WorldChatMessage } from '../data/worldChat';

export interface WorldChatFeed { server_now: string; world_id: number; messages: WorldChatMessage[]; }
export const readWorldChat = (afterId = 0) => callWorld<WorldChatFeed>('world_chat_read', { after_id: afterId });
export const sendWorldChat = (body: string, requestId: string) =>
  callWorld<{ id: number }>('world_chat_send', { message_body: body, request_id: requestId });
export const reportWorldChat = (messageId: number, reason: ChatReportReason) =>
  callWorld<{ reported: boolean; hidden: boolean }>('world_chat_report', { message_id: messageId, report_reason: reason });
