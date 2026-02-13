import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { listChannels } from '../slack/client.js';

export function registerListChannels(server: McpServer): void {
  server.tool(
    'list_channels',
    'List Slack channels in a workspace. Returns channel names, IDs, topics, and member counts.',
    {
      workspace: z.string().optional().describe('Workspace name (e.g. "voyage"). Uses default if not specified.'),
      include_private: z.boolean().optional().describe('Include private channels (default: false)'),
      limit: z.number().optional().describe('Max channels to return (default: 200)'),
    },
    async ({ workspace, include_private, limit }) => {
      try {
        const results = await listChannels({
          workspace: workspace ?? undefined,
          include_private: include_private ?? undefined,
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
