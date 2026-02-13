import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { sendDM } from '../slack/client.js';

export function registerSendDM(server: McpServer): void {
  server.tool(
    'send_dm',
    'Send a direct message to a Slack user. Looks up user by name, display name, email, or ID.',
    {
      user: z.string().describe('User name, display name, email, or Slack user ID'),
      text: z.string().describe('Message text. Supports Slack mrkdwn formatting.'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
    },
    async ({ user, text, workspace }) => {
      try {
        const result = await sendDM({
          user,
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
