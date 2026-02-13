import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { addReaction } from '../slack/client.js';

export function registerAddReaction(server: McpServer): void {
  server.tool(
    'add_reaction',
    'Add an emoji reaction to a Slack message.',
    {
      channel: z.string().describe('Channel name or ID'),
      timestamp: z.string().describe('Message timestamp to react to'),
      emoji: z.string().describe('Emoji name without colons (e.g. "thumbsup", "rocket")'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
    },
    async ({ channel, timestamp, emoji, workspace }) => {
      try {
        const ok = await addReaction({
          channel,
          timestamp,
          emoji,
          workspace: workspace ?? undefined,
        });

        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ ok }, null, 2) }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: 'text' as const, text: `Error: ${message}` }], isError: true };
      }
    },
  );
}
