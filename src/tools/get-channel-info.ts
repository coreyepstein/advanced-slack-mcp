import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getChannelInfo } from '../slack/client.js';

export function registerGetChannelInfo(server: McpServer): void {
  server.tool(
    'get_channel_info',
    'Get detailed info about a Slack channel including topic, purpose, and member count.',
    {
      channel: z.string().describe('Channel name or ID'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
    },
    async ({ channel, workspace }) => {
      try {
        const result = await getChannelInfo({
          channel,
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
