import { WebClient } from '@slack/web-api';
import { type WorkspaceConfig, resolveWorkspace, getEffectiveToken } from '../config.js';
import type {
  ChannelInfo,
  MessageInfo,
  UserInfo,
  ThreadInfo,
  SendResult,
  FileUploadResult,
} from './types.js';

// ---------------------------------------------------------------------------
// Client cache: multiple WebClients per workspace, keyed by workspace:tokenPrefix
// ---------------------------------------------------------------------------

const CLIENT_CACHE = new Map<string, WebClient>();

/** Set of cache keys that have already logged auth.test() identity */
const IDENTITY_LOGGED = new Set<string>();

/**
 * Get (or create) a WebClient for the given workspace with token preference.
 *
 * Cache key = `{workspace}:{tokenPrefix}` where tokenPrefix is the first 4
 * chars of the resolved token (e.g. "xoxp" or "xoxb"). This allows caching
 * separate clients for bot and user tokens within the same workspace.
 *
 * On first creation of each client, calls auth.test() to log the identity.
 */
function getClient(
  workspace?: string | WorkspaceConfig,
  prefer: 'user' | 'bot' = 'bot',
): { client: WebClient; ws: WorkspaceConfig } {
  const ws = typeof workspace === 'string' || workspace === undefined
    ? resolveWorkspace(workspace)
    : workspace;

  const token = getEffectiveToken(ws, prefer);
  const tokenPrefix = token.slice(0, 4);
  const cacheKey = `${ws.name}:${tokenPrefix}`;

  const cached = CLIENT_CACHE.get(cacheKey);
  if (cached) return { client: cached, ws };

  const client = new WebClient(token);
  CLIENT_CACHE.set(cacheKey, client);

  // Log identity on first client creation (fire-and-forget)
  if (!IDENTITY_LOGGED.has(cacheKey)) {
    IDENTITY_LOGGED.add(cacheKey);
    client.auth.test().then(res => {
      const tokenType = token.startsWith('xoxp-') ? 'user' : 'bot';
      console.error(
        `[slack-mcp] ${ws.name}: authenticated as "${res.user}" (${tokenType} token, team: ${res.team})`,
      );
    }).catch(err => {
      console.error(`[slack-mcp] ${ws.name}: auth.test() failed for ${tokenPrefix} token:`, err?.message || err);
    });
  }

  return { client, ws };
}

// ---------------------------------------------------------------------------
// Channels
// ---------------------------------------------------------------------------

/**
 * List channels the bot is a member of (or all visible channels).
 */
export async function listChannels(opts?: {
  workspace?: string;
  include_private?: boolean;
  limit?: number;
}): Promise<ChannelInfo[]> {
  const { client } = getClient(opts?.workspace, 'user');
  const limit = opts?.limit ?? 200;
  const types = opts?.include_private
    ? 'public_channel,private_channel'
    : 'public_channel';

  const result = await client.conversations.list({
    types,
    limit,
    exclude_archived: true,
  });

  return (result.channels || []).map(ch => ({
    id: ch.id || '',
    name: ch.name || '',
    is_channel: ch.is_channel || false,
    is_private: ch.is_private || false,
    is_member: ch.is_member || false,
    topic: (ch.topic as any)?.value || '',
    purpose: (ch.purpose as any)?.value || '',
    num_members: ch.num_members || 0,
  }));
}

/**
 * Resolve a channel name (e.g. "#crew" or "crew") to a channel ID.
 *
 * Falls back to search-based resolution when conversations.list cannot find the
 * channel (e.g. private channels when the token lacks groups:read scope).
 */
export async function resolveChannel(
  channelInput: string,
  workspace?: string,
): Promise<string> {
  // If it looks like an ID already (starts with C/G), return as-is
  if (/^[CG][A-Z0-9]+$/.test(channelInput)) return channelInput;

  // Strip leading #
  const name = channelInput.replace(/^#/, '');

  const channels = await listChannels({ workspace, include_private: true });
  const match = channels.find(ch => ch.name === name);
  if (match) return match.id;

  // Fallback: search for a message in the channel to discover its ID.
  // This works when the user token has search:read but not groups:read.
  const ws = typeof workspace === 'string' || workspace === undefined
    ? resolveWorkspace(workspace)
    : workspace as WorkspaceConfig;

  if (ws.userToken) {
    try {
      const searchClient = new WebClient(ws.userToken);
      const searchResult = await searchClient.search.messages({
        query: `in:#${name}`,
        count: 1,
      });
      const firstMatch = (searchResult.messages as any)?.matches?.[0];
      if (firstMatch?.channel?.id) {
        return firstMatch.channel.id;
      }
    } catch {
      // search failed, fall through to error
    }
  }

  const available = channels.map(ch => `#${ch.name}`).slice(0, 20).join(', ');
  throw new Error(`Channel "${channelInput}" not found. Available: ${available}`);
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

/**
 * Read recent messages from a channel.
 */
export async function readChannel(opts: {
  channel: string;
  workspace?: string;
  limit?: number;
}): Promise<MessageInfo[]> {
  const { client } = getClient(opts.workspace, 'user');
  const channelId = await resolveChannel(opts.channel, opts.workspace);

  const result = await client.conversations.history({
    channel: channelId,
    limit: opts.limit ?? 25,
  });

  return (result.messages || []).map(msg => ({
    ts: msg.ts || '',
    user: msg.user || '',
    text: msg.text || '',
    thread_ts: msg.thread_ts,
    reply_count: (msg as any).reply_count,
    reactions: (msg.reactions || []).map(r => ({
      name: r.name || '',
      count: r.count || 0,
      users: r.users || [],
    })),
  }));
}

/**
 * Read a thread.
 */
export async function readThread(opts: {
  channel: string;
  thread_ts: string;
  workspace?: string;
  limit?: number;
}): Promise<ThreadInfo> {
  const { client } = getClient(opts.workspace, 'user');
  const channelId = await resolveChannel(opts.channel, opts.workspace);

  const result = await client.conversations.replies({
    channel: channelId,
    ts: opts.thread_ts,
    limit: opts.limit ?? 100,
  });

  const messages = (result.messages || []).map(msg => ({
    ts: msg.ts || '',
    user: msg.user || '',
    text: msg.text || '',
    thread_ts: msg.thread_ts,
    reply_count: (msg as any).reply_count,
    reactions: (msg.reactions || []).map(r => ({
      name: r.name || '',
      count: r.count || 0,
      users: r.users || [],
    })),
  }));

  return {
    channel: channelId,
    thread_ts: opts.thread_ts,
    messages,
  };
}

/**
 * Send a message to a channel.
 */
export async function sendMessage(opts: {
  channel: string;
  text: string;
  workspace?: string;
  thread_ts?: string;
  unfurl_links?: boolean;
  unfurl_media?: boolean;
}): Promise<SendResult> {
  const { client } = getClient(opts.workspace, 'user');
  const channelId = await resolveChannel(opts.channel, opts.workspace);

  const result = await client.chat.postMessage({
    channel: channelId,
    text: opts.text,
    thread_ts: opts.thread_ts,
    unfurl_links: opts.unfurl_links ?? true,
    unfurl_media: opts.unfurl_media ?? true,
  });

  return {
    ok: result.ok || false,
    channel: (result as any).channel || channelId,
    ts: (result as any).ts || '',
    message: result.message
      ? {
          ts: result.message.ts || '',
          user: result.message.user || '',
          text: result.message.text || '',
        }
      : undefined,
  };
}

/**
 * Reply in a thread.
 */
export async function replyInThread(opts: {
  channel: string;
  thread_ts: string;
  text: string;
  workspace?: string;
}): Promise<SendResult> {
  return sendMessage({
    channel: opts.channel,
    text: opts.text,
    workspace: opts.workspace,
    thread_ts: opts.thread_ts,
  });
}

/**
 * Add a reaction to a message.
 */
export async function addReaction(opts: {
  channel: string;
  timestamp: string;
  emoji: string;
  workspace?: string;
}): Promise<boolean> {
  const { client } = getClient(opts.workspace, 'user');
  const channelId = await resolveChannel(opts.channel, opts.workspace);

  const result = await client.reactions.add({
    channel: channelId,
    timestamp: opts.timestamp,
    name: opts.emoji.replace(/:/g, ''),
  });

  return result.ok || false;
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

/**
 * List users in the workspace.
 */
export async function listUsers(opts?: {
  workspace?: string;
  limit?: number;
}): Promise<UserInfo[]> {
  const { client } = getClient(opts?.workspace, 'user');

  const result = await client.users.list({
    limit: opts?.limit ?? 200,
  });

  return (result.members || [])
    .filter(m => !m.deleted)
    .map(m => ({
      id: m.id || '',
      name: m.name || '',
      real_name: m.real_name || (m.profile as any)?.real_name || '',
      display_name: (m.profile as any)?.display_name || '',
      email: (m.profile as any)?.email,
      is_bot: m.is_bot || false,
      is_admin: m.is_admin || false,
      timezone: m.tz,
    }));
}

/**
 * Look up a user by name, display name, or email.
 */
export async function findUser(opts: {
  query: string;
  workspace?: string;
}): Promise<UserInfo | null> {
  const users = await listUsers({ workspace: opts.workspace });
  const lower = opts.query.toLowerCase();

  return (
    users.find(u => u.name.toLowerCase() === lower) ||
    users.find(u => u.display_name.toLowerCase() === lower) ||
    users.find(u => u.real_name.toLowerCase() === lower) ||
    users.find(u => u.email?.toLowerCase() === lower) ||
    users.find(u => u.id === opts.query) ||
    null
  );
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/**
 * Search messages across the workspace.
 * Note: requires a user token (xoxp-) for search, not bot token.
 */
export async function searchMessages(opts: {
  query: string;
  workspace?: string;
  count?: number;
}): Promise<MessageInfo[]> {
  // search.messages hard-requires a user token (xoxp-) — bot tokens cannot search
  const ws = typeof opts.workspace === 'string' || opts.workspace === undefined
    ? resolveWorkspace(opts.workspace)
    : opts.workspace;

  if (!ws.userToken) {
    throw new Error(
      `search.messages requires a user token (xoxp-) for workspace "${ws.name}". ` +
      'Bot tokens cannot use search:read. ' +
      `Set SLACK_TOKEN_${ws.name.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_USER environment variable.`,
    );
  }

  // Force user token — no fallback to bot
  const { client } = getClient(ws, 'user');

  try {
    const result = await client.search.messages({
      query: opts.query,
      count: opts.count ?? 20,
      sort: 'timestamp',
      sort_dir: 'desc',
    });

    const matches = (result.messages as any)?.matches || [];
    return matches.map((msg: any) => ({
      ts: msg.ts || '',
      user: msg.user || '',
      text: msg.text || '',
      thread_ts: msg.thread_ts,
    }));
  } catch (err: any) {
    // Provide helpful error if scope is missing despite having a user token
    if (err?.data?.error === 'missing_scope' || err?.data?.error === 'not_allowed_token_type') {
      throw new Error(
        'search.messages requires the search:read scope on your user token (xoxp-). ' +
        'Add it in your Slack app\'s OAuth & Permissions settings.',
      );
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// DMs
// ---------------------------------------------------------------------------

/**
 * Send a direct message to a user.
 */
export async function sendDM(opts: {
  user: string;
  text: string;
  workspace?: string;
}): Promise<SendResult> {
  const { client } = getClient(opts.workspace, 'user');

  // Resolve user to ID if needed
  let userId = opts.user;
  if (!/^U[A-Z0-9]+$/.test(userId)) {
    const found = await findUser({ query: opts.user, workspace: opts.workspace });
    if (!found) throw new Error(`User "${opts.user}" not found`);
    userId = found.id;
  }

  // Open DM channel
  const dm = await client.conversations.open({ users: userId });
  const channelId = dm.channel?.id;
  if (!channelId) throw new Error(`Could not open DM with ${opts.user}`);

  const result = await client.chat.postMessage({
    channel: channelId,
    text: opts.text,
  });

  return {
    ok: result.ok || false,
    channel: channelId,
    ts: (result as any).ts || '',
  };
}

// ---------------------------------------------------------------------------
// File Upload
// ---------------------------------------------------------------------------

/**
 * Upload a file to a channel.
 */
export async function uploadFile(opts: {
  channel: string;
  file_path: string;
  title?: string;
  comment?: string;
  workspace?: string;
}): Promise<FileUploadResult> {
  const { client } = getClient(opts.workspace, 'user');
  const channelId = await resolveChannel(opts.channel, opts.workspace);

  const fs = await import('fs');
  const content = fs.readFileSync(opts.file_path);
  const filename = opts.file_path.split('/').pop() || 'file';

  const result = await client.filesUploadV2({
    channel_id: channelId,
    file: content,
    filename,
    title: opts.title || filename,
    initial_comment: opts.comment,
  });

  return {
    ok: true,
    file_id: (result as any).file?.id || '',
    url: (result as any).file?.permalink,
  };
}

// ---------------------------------------------------------------------------
// Channel Info
// ---------------------------------------------------------------------------

/**
 * Get detailed info about a channel.
 */
export async function getChannelInfo(opts: {
  channel: string;
  workspace?: string;
}): Promise<ChannelInfo> {
  const { client } = getClient(opts.workspace, 'user');
  const channelId = await resolveChannel(opts.channel, opts.workspace);

  const result = await client.conversations.info({
    channel: channelId,
  });

  const ch = result.channel as any;
  return {
    id: ch?.id || '',
    name: ch?.name || '',
    is_channel: ch?.is_channel || false,
    is_private: ch?.is_private || false,
    is_member: ch?.is_member || false,
    topic: ch?.topic?.value || '',
    purpose: ch?.purpose?.value || '',
    num_members: ch?.num_members || 0,
  };
}
