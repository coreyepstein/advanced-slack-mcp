import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { listUsers } from '../slack/client.js';

export function registerListUsers(server: McpServer): void {
  server.tool(
    'list_users',
    'List users in a Slack workspace. Returns names, display names, emails, and admin status.',
    {
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
      limit: z.number().optional().describe('Max users to return (default: 200)'),
    },
    async ({ workspace, limit }) => {
      try {
        const results = await listUsers({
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
