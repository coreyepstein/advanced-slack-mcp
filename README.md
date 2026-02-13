# slack-mcp

Slack MCP server for Claude Code — multi-workspace messaging, channels, and threads.

## Setup

### 1. Create a Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **From scratch**
2. Name it (e.g. "HQ Bot") and select your workspace
3. Go to **OAuth & Permissions** → **Bot Token Scopes** and add:

   ```
   channels:read        — List channels
   channels:history     — Read channel messages
   chat:write           — Send messages
   groups:read          — List private channels
   groups:history       — Read private channel messages
   im:write             — Send DMs
   users:read           — List users
   users:read.email     — Read user emails
   files:write          — Upload files
   reactions:write      — Add reactions
   ```

   Optional (requires User Token, not Bot Token):
   ```
   search:read          — Search messages
   ```

4. **Install to Workspace** → Copy the **Bot User OAuth Token** (`xoxb-...`)
5. Repeat for each workspace (Voyage, Indigo, etc.)

### 2. Configure workspaces.json

```bash
cp workspaces.example.json workspaces.json
```

Edit `workspaces.json` with your tokens:

```json
{
  "workspaces": [
    {
      "name": "voyage",
      "team_id": "T_YOUR_TEAM_ID",
      "token": "xoxb-your-bot-token"
    }
  ],
  "default": "voyage"
}
```

Or run the interactive setup:

```bash
npx tsx src/auth.ts --setup
```

### 3. Verify

```bash
npx tsx src/auth.ts --check
```

### 4. Add to MCP config

In your project's `.mcp.json`:

```json
{
  "mcpServers": {
    "slack": {
      "type": "stdio",
      "command": "npx",
      "args": ["tsx", "/path/to/slack-mcp/src/server.ts"]
    }
  }
}
```

### 5. Invite the bot

In each Slack channel you want to use, invite the bot:
```
/invite @HQ Bot
```

## Tools (12)

### Channel Tools
- **list_channels** — List channels in a workspace
- **read_channel** — Read recent messages from a channel
- **read_thread** — Read all messages in a thread
- **get_channel_info** — Get channel details (topic, purpose, members)

### Message Tools
- **send_message** — Send a message to a channel
- **reply_thread** — Reply in a thread
- **send_dm** — Send a direct message to a user

### User Tools
- **list_users** — List workspace members
- **find_user** — Find a user by name, email, or ID

### Utility Tools
- **add_reaction** — React to a message with an emoji
- **search_messages** — Search messages (requires user token)
- **upload_file** — Upload a file to a channel

## Multi-Workspace

All tools accept an optional `workspace` parameter:

```
send_message(channel: "crew", text: "hello", workspace: "voyage")
send_message(channel: "general", text: "hello", workspace: "indigo")
```

If not specified, uses the `default` workspace from `workspaces.json`.

## Architecture

Mirrors the [gmail-mcp](https://github.com/coreyepstein/gmail-mcp) pattern:
- `workspaces.json` — multi-workspace config (like `accounts.json` in gmail-mcp)
- `src/config.ts` — workspace resolution
- `src/slack/client.ts` — Slack Web API wrapper with client caching
- `src/slack/types.ts` — shared types
- `src/tools/*.ts` — one file per MCP tool
- `src/server.ts` — MCP server entry point
- `src/auth.ts` — setup and status check CLI
