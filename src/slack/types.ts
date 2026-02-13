/**
 * Shared types for the Slack MCP server.
 */

/** Summary of a Slack channel. */
export interface ChannelInfo {
  id: string;
  name: string;
  is_channel: boolean;
  is_private: boolean;
  is_member: boolean;
  topic: string;
  purpose: string;
  num_members: number;
}

/** Summary of a Slack message. */
export interface MessageInfo {
  ts: string;
  user: string;
  text: string;
  thread_ts?: string;
  reply_count?: number;
  reactions?: ReactionInfo[];
}

/** Reaction on a message. */
export interface ReactionInfo {
  name: string;
  count: number;
  users: string[];
}

/** User profile info. */
export interface UserInfo {
  id: string;
  name: string;
  real_name: string;
  display_name: string;
  email?: string;
  is_bot: boolean;
  is_admin: boolean;
  timezone?: string;
}

/** Thread with its messages. */
export interface ThreadInfo {
  channel: string;
  thread_ts: string;
  messages: MessageInfo[];
}

/** Result from sending a message. */
export interface SendResult {
  ok: boolean;
  channel: string;
  ts: string;
  message?: MessageInfo;
}

/** Result from file upload. */
export interface FileUploadResult {
  ok: boolean;
  file_id: string;
  url?: string;
}

/** Search result entry. */
export interface SearchResult {
  channel: ChannelInfo;
  messages: MessageInfo[];
  total: number;
}
