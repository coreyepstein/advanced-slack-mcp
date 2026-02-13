import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { findUser } from '../slack/client.js';

export function registerFindUser(server: McpServer): void {
  server.tool(
    'find_user',
    'Find a Slack user by name, display name, email, or ID. Returns profile details.',
    {
      query: z.string().describe('User name, display name, email, or Slack user ID to search for'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
    },
    async ({ query, workspace }) => {
      try {
        const result = await findUser({
          query,
          workspace: workspace ?? undefined,
        });

        if (!result) {
          return {
            content: [{ type: 'text' as const, text: `No user found matching "${query}"` }],
          };
        }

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
