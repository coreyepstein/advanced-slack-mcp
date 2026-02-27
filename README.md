# Slack MCP Server

A Slack [MCP server](https://modelcontextprotocol.io) for [Claude Code](https://docs.anthropic.com/en/docs/claude-code) that provides full messaging, channels, and threads across multiple Slack workspaces.

## Features

- **12 tools**: list channels, read messages, send messages, threads, DMs, reactions, search, file upload
- **Multi-workspace** support with simple aliases
- **Bot token** authentication — no OAuth flow needed
- **Interactive setup CLI** for workspace configuration
- **Channel name resolution** — use `#general` or `general`, not just IDs

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/coreyepstein/advanced-slack-mcp.git
cd advanced-slack-mcp
npm install
```

### 2. Create a Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **From scratch**
2. Name it (e.g. "Claude Bot") and select your workspace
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
5. Repeat for each additional workspace

### 3. Configure Workspaces

```bash
cp workspaces.example.json workspaces.json
```

Edit `workspaces.json` with your workspace names and team IDs (tokens are **not** stored here):

```json
{
  "workspaces": [
    {
      "name": "my-company",
      "team_id": "T_YOUR_TEAM_ID"
    }
  ],
  "default": "my-company"
}
```

Then set your tokens via environment variables:

```bash
export SLACK_TOKEN_MY_COMPANY_BOT="xoxb-your-bot-token"
# Optional: user token for search
export SLACK_TOKEN_MY_COMPANY_USER="xoxp-your-user-token"
```

The env var naming convention is `SLACK_TOKEN_{NAME}_BOT` and `SLACK_TOKEN_{NAME}_USER`, where `{NAME}` is the workspace name uppercased with non-alphanumeric characters replaced by underscores.

Or run the interactive setup:

```bash
npm run auth -- --setup
```

You can add as many workspaces as you want. Each needs a unique `name`.

### 4. Verify

```bash
npm run auth:check
```

### 5. Add to Claude Code

Add to your MCP config (project `.mcp.json` or `~/.claude.json`):

```json
{
  "mcpServers": {
    "slack": {
      "type": "stdio",
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/slack-mcp/src/server.ts"],
      "env": {
        "SLACK_TOKEN_MY_COMPANY_BOT": "xoxb-your-bot-token"
      }
    }
  }
}
```

> **Important:** Use the absolute path to `src/server.ts`. Tokens are passed via `env` — never commit them to `workspaces.json`.

### 6. Invite the Bot

In each Slack channel you want to read/write, invite the bot:

```
/invite @Claude Bot
```

## Tools

| Tool | Description |
|------|-------------|
| `list_channels` | List channels in a workspace |
| `read_channel` | Read recent messages from a channel |
| `read_thread` | Read all messages in a thread |
| `get_channel_info` | Get channel details (topic, purpose, members) |
| `send_message` | Send a message to a channel |
| `reply_thread` | Reply in a thread |
| `send_dm` | Send a direct message to a user |
| `list_users` | List workspace members |
| `find_user` | Find a user by name, email, or ID |
| `add_reaction` | React to a message with an emoji |
| `search_messages` | Search messages (requires user token) |
| `upload_file` | Upload a file to a channel |

All tools accept an optional `workspace` parameter (name or team ID). Defaults to the workspace set in `workspaces.json`.

## Multi-Workspace

```
send_message(channel: "general", text: "hello", workspace: "my-company")
send_message(channel: "team", text: "hello", workspace: "other-company")
```

If `workspace` is omitted, uses the `default` from `workspaces.json`.

## Troubleshooting

| Error | Fix |
|-------|-----|
| `workspaces.json not found` | Copy `workspaces.example.json` to `workspaces.json` |
| `invalid_auth` | Check your bot token — regenerate from Slack app settings |
| `channel_not_found` | Invite the bot to the channel: `/invite @Claude Bot` |
| `missing_scope` | Add the required scope in your Slack app's OAuth settings |
| `not_allowed_token_type` | `search_messages` requires a user token (`xoxp-`), not bot token |
| `not_in_channel` | Bot needs to be invited to the channel first |

## Security

> **Token in git history:** An earlier version of this repo stored a Slack bot token directly in `workspaces.json`. That token has since been rotated, but it may still appear in the git commit history. If you forked or cloned this repo before the token was removed, the old token in your local history is **already invalidated** and poses no risk.
>
> **Best practice:** Always pass tokens via environment variables (see [Configure Workspaces](#3-configure-workspaces) above). Never commit tokens to `workspaces.json` or any other tracked file. The `.gitignore` excludes `workspaces.json` to prevent accidental commits.

## Architecture

```
src/
  server.ts           — MCP server entry point
  config.ts           — workspace resolution
  auth.ts             — setup and status check CLI
  slack/
    client.ts         — Slack Web API wrapper with client caching
    types.ts          — shared types
  tools/
    *.ts              — one file per MCP tool (12 tools)
```

## License

MIT
