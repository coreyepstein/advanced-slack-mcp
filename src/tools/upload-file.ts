import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { uploadFile } from '../slack/client.js';

export function registerUploadFile(server: McpServer): void {
  server.tool(
    'upload_file',
    'Upload a file to a Slack channel. Supports images, documents, and other file types.',
    {
      channel: z.string().describe('Channel name or ID to upload to'),
      file_path: z.string().describe('Absolute path to the file to upload'),
      workspace: z.string().optional().describe('Workspace name. Uses default if not specified.'),
      title: z.string().optional().describe('File title (default: filename)'),
      comment: z.string().optional().describe('Message to post with the file'),
    },
    async ({ channel, file_path, workspace, title, comment }) => {
      try {
        const result = await uploadFile({
          channel,
          file_path,
          workspace: workspace ?? undefined,
          title: title ?? undefined,
          comment: comment ?? undefined,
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
