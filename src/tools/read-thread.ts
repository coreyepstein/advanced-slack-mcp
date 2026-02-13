import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { readThread } from '../slack/client.js';

export function registerReadThread(server: McpServer): void {
  server.tool(
    'read_thread',
    'Read all messages in a Slack thread. Returns the parent message and all replies.',
    {
      channel: z.string().describe('Channel name or ID where the thread is'),
      thread_ts: z.string().describe('Timestamp of the parent message (thread_ts)'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
      limit: z.number().optional().describe('Max messages to return (default: 100)'),
    },
    async ({ channel, thread_ts, workspace, limit }) => {
      try {
        const result = await readThread({
          channel,
          thread_ts,
          workspace: workspace ?? undefined,
          limit: limit ?? undefined,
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
