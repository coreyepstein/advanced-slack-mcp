import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { searchMessages } from '../slack/client.js';

export function registerSearchMessages(server: McpServer): void {
  server.tool(
    'search_messages',
    'Search Slack messages across channels. Note: requires a user token (xoxp-) with search:read scope.',
    {
      query: z.string().describe('Search query (uses Slack search syntax)'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
      count: z.number().optional().describe('Max results to return (default: 20)'),
    },
    async ({ query, workspace, count }) => {
      try {
        const results = await searchMessages({
          query,
          workspace: workspace ?? undefined,
          count: count ?? undefined,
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
