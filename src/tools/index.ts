import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerListChannels } from './list-channels.js';
import { registerReadChannel } from './read-channel.js';
import { registerReadThread } from './read-thread.js';
import { registerSendMessage } from './send-message.js';
import { registerReplyThread } from './reply-thread.js';
import { registerSendDM } from './send-dm.js';
import { registerListUsers } from './list-users.js';
import { registerFindUser } from './find-user.js';
import { registerAddReaction } from './add-reaction.js';
import { registerSearchMessages } from './search-messages.js';
import { registerUploadFile } from './upload-file.js';
import { registerGetChannelInfo } from './get-channel-info.js';

/**
 * Register all Slack MCP tools with the server.
 */
export function registerAllTools(server: McpServer): void {
  // Channel tools
  registerListChannels(server);
  registerReadChannel(server);
  registerReadThread(server);
  registerGetChannelInfo(server);

  // Message tools
  registerSendMessage(server);
  registerReplyThread(server);
  registerSendDM(server);

  // User tools
  registerListUsers(server);
  registerFindUser(server);

  // Utility tools
  registerAddReaction(server);
  registerSearchMessages(server);
  registerUploadFile(server);
}
