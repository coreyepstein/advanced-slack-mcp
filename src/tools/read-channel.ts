import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { readChannel } from '../slack/client.js';

export function registerReadChannel(server: McpServer): void {
  server.tool(
    'read_channel',
    'Read recent messages from a Slack channel. Returns messages with user, text, timestamp, and reactions.',
    {
      channel: z.string().describe('Channel name (e.g. "crew" or "#crew") or channel ID'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
      limit: z.number().optional().describe('Max messages to return (default: 25)'),
    },
    async ({ channel, workspace, limit }) => {
      try {
        const results = await readChannel({
          channel,
          workspace: workspace ?? undefined,
          limit: limit ?? undefined,
        });

        return {
          content: [{ type: 'text' as const, text: JSON.stringify(results, null, 2) }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: 'text' as const, text: `Error: ${message}` }], isError: true };
      }
    },
  );
}
