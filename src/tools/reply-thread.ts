import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { replyInThread } from '../slack/client.js';

export function registerReplyThread(server: McpServer): void {
  server.tool(
    'reply_thread',
    'Reply to a message in a thread. Shorthand for send_message with thread_ts.',
    {
      channel: z.string().describe('Channel name or ID'),
      thread_ts: z.string().describe('Timestamp of the parent message to reply to'),
      text: z.string().describe('Reply text. Supports Slack mrkdwn formatting.'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
    },
    async ({ channel, thread_ts, text, workspace }) => {
      try {
        const result = await replyInThread({
          channel,
          thread_ts,
          text,
          workspace: workspace ?? undefined,
        });

        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: 'text' as const, text: `Error: ${message}` }], isError: true };
      }
    },
  );
}
