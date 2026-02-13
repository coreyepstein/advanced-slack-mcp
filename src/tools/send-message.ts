import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { sendMessage } from '../slack/client.js';

export function registerSendMessage(server: McpServer): void {
  server.tool(
    'send_message',
    'Send a message to a Slack channel. Returns the sent message timestamp and channel.',
    {
      channel: z.string().describe('Channel name (e.g. "crew" or "#general") or channel ID'),
      text: z.string().describe('Message text to send. Supports Slack mrkdwn formatting.'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
      thread_ts: z.string().optional().describe('Thread timestamp to reply in (makes this a threaded reply)'),
      unfurl_links: z.boolean().optional().describe('Unfurl URLs in the message (default: true)'),
    },
    async ({ channel, text, workspace, thread_ts, unfurl_links }) => {
      try {
        const result = await sendMessage({
          channel,
          text,
          workspace: workspace ?? undefined,
          thread_ts: thread_ts ?? undefined,
          unfurl_links: unfurl_links ?? undefined,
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
