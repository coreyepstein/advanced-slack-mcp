#!/usr/bin/env node
/**
 * Auth CLI for slack-mcp.
 *
 * Usage:
 *   npx tsx src/auth.ts --check        — Show status of all configured workspaces
 *   npx tsx src/auth.ts --setup        — Interactive setup: configure workspace tokens
 *
 * Tokens come from env vars (preferred) or legacy workspaces.json inline tokens.
 * Env var convention:
 *   SLACK_TOKEN_{NAME}_BOT   — Bot token (xoxb-...)
 *   SLACK_TOKEN_{NAME}_USER  — User token (xoxp-...)
 *
 * Get tokens from: https://api.slack.com/apps → Your App → OAuth & Permissions
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { fileURLToPath } from 'url';
import { WebClient } from '@slack/web-api';
import { getWorkspaces, getDefaultWorkspace, envPrefix, type WorkspaceConfig } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(PROJECT_ROOT, 'workspaces.json');

const USER_TOKEN_SCOPES = [
  'chat:write',
  'channels:read',
  'channels:history',
  'groups:read',
  'groups:history',
  'im:read',
  'im:write',
  'mpim:read',
  'mpim:write',
  'users:read',
  'users:read.email',
  'files:write',
  'reactions:write',
  'search:read',
];

const BOT_TOKEN_SCOPES = [
  'channels:read',
  'channels:history',
  'chat:write',
  'groups:read',
  'groups:history',
  'im:write',
  'users:read',
  'users:read.email',
  'files:write',
  'reactions:write',
];

/**
 * Test a single token with auth.test() and return status info.
 */
async function testToken(token: string): Promise<{ ok: boolean; user?: string; team?: string; error?: string }> {
  try {
    const client = new WebClient(token);
    const result = await client.auth.test();
    return { ok: !!result.ok, user: result.user as string, team: result.team as string };
  } catch (err: any) {
    return { ok: false, error: err.data?.error || err.message };
  }
}

/**
 * --check: Read workspaces from config.ts (env var resolution) and validate each token.
 * Shows per-workspace: name, bot token status, user token status.
 */
async function checkStatus(): Promise<void> {
  let workspaces: WorkspaceConfig[];
  let defaultWs: string;

  try {
    workspaces = getWorkspaces();
    defaultWs = getDefaultWorkspace();
  } catch {
    console.log('\nNo workspaces.json found. Run: npx tsx src/auth.ts --setup\n');
    return;
  }

  if (workspaces.length === 0) {
    console.log('\nNo workspaces configured. Run: npx tsx src/auth.ts --setup\n');
    return;
  }

  console.log('\nWorkspace Health Check:');
  console.log('\u2500'.repeat(70));

  for (const ws of workspaces) {
    console.log(`\n  Workspace: ${ws.name}${ws.name === defaultWs ? ' (default)' : ''}`);

    // Bot token check
    if (ws.botToken) {
      const bot = await testToken(ws.botToken);
      if (bot.ok) {
        console.log(`    Bot token:  + connected as @${bot.user} in ${bot.team}`);
      } else {
        console.log(`    Bot token:  - invalid (${bot.error})`);
      }
    } else {
      console.log(`    Bot token:  - missing`);
      console.log(`                  Set env: SLACK_TOKEN_${envPrefix(ws.name)}_BOT=xoxb-...`);
    }

    // User token check
    if (ws.userToken) {
      const user = await testToken(ws.userToken);
      if (user.ok) {
        console.log(`    User token: + connected as @${user.user} in ${user.team}`);
      } else {
        console.log(`    User token: - invalid (${user.error})`);
      }
    } else {
      console.log(`    User token: - missing (optional — needed for search:read)`);
      console.log(`                  Set env: SLACK_TOKEN_${envPrefix(ws.name)}_USER=xoxp-...`);
    }
  }

  console.log('\n' + '\u2500'.repeat(70));
  console.log(`  Default workspace: ${defaultWs}\n`);
}

/**
 * --setup: Interactive flow to configure workspace tokens.
 * Guides user through obtaining both bot and user tokens, then outputs env var config.
 */
async function setup(): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (q: string): Promise<string> =>
    new Promise(resolve => rl.question(q, resolve));

  console.log('\n=== Slack MCP Setup ===\n');
  console.log('This will guide you through configuring Slack workspace tokens.');
  console.log('You need a Slack App with Bot and (optionally) User tokens.\n');

  console.log('Step 1: Create or open your Slack App');
  console.log('  https://api.slack.com/apps\n');

  console.log('Step 2: Add Bot Token Scopes (OAuth & Permissions → Bot Token Scopes):');
  console.log(`  ${BOT_TOKEN_SCOPES.join(', ')}\n`);

  console.log('Step 3: Install the app to your workspace to get a Bot Token (xoxb-...)\n');

  console.log('Step 4 (optional): Add User Token Scopes (OAuth & Permissions → User Token Scopes):');
  console.log(`  ${USER_TOKEN_SCOPES.join(', ')}\n`);

  console.log('Step 5 (optional): After adding user scopes, reinstall the app.');
  console.log('  The User OAuth Token (xoxp-...) appears on the OAuth & Permissions page.\n');

  console.log('\u2500'.repeat(60));

  interface SetupEntry {
    name: string;
    team_id: string;
    botToken?: string;
    userToken?: string;
  }

  const workspaces: SetupEntry[] = [];
  let addMore = true;

  while (addMore) {
    console.log('');
    const name = await question('Workspace name (e.g. "voyage"): ');
    if (!name.trim()) {
      console.log('Skipped — no name entered.');
      const more = await question('\nAdd another workspace? (y/n): ');
      addMore = more.toLowerCase() === 'y';
      continue;
    }

    const wsName = name.trim().toLowerCase();
    const prefix = envPrefix(wsName);

    // Bot token
    const botToken = await question('Bot token (xoxb-..., required): ');
    if (botToken && !botToken.startsWith('xoxb-')) {
      console.log('  Warning: Bot tokens typically start with xoxb-');
    }

    // Validate bot token
    if (botToken) {
      const result = await testToken(botToken);
      if (result.ok) {
        console.log(`  Bot connected: @${result.user} in ${result.team}`);
      } else {
        console.log(`  Bot validation failed: ${result.error} (saved anyway)`);
      }
    }

    // User token (optional)
    const userToken = await question('User token (xoxp-..., optional — press Enter to skip): ');
    if (userToken && !userToken.startsWith('xoxp-')) {
      console.log('  Warning: User tokens typically start with xoxp-');
    }

    if (userToken) {
      const result = await testToken(userToken);
      if (result.ok) {
        console.log(`  User connected: @${result.user} in ${result.team}`);
      } else {
        console.log(`  User validation failed: ${result.error} (saved anyway)`);
      }
    }

    // Determine team_id from whichever token validated
    let teamId = '';
    if (botToken) {
      try {
        const client = new WebClient(botToken);
        const r = await client.auth.test();
        teamId = (r.team_id as string) || '';
      } catch { /* already warned above */ }
    }

    workspaces.push({
      name: wsName,
      team_id: teamId,
      botToken: botToken || undefined,
      userToken: userToken || undefined,
    });

    console.log(`  Added workspace: ${wsName}`);

    const more = await question('\nAdd another workspace? (y/n): ');
    addMore = more.toLowerCase() === 'y';
  }

  if (workspaces.length === 0) {
    console.log('\nNo workspaces configured.');
    rl.close();
    return;
  }

  // Default workspace
  const defaultWs = workspaces.length === 1
    ? workspaces[0].name
    : await question(`\nDefault workspace (${workspaces.map(w => w.name).join(', ')}): `);

  // Write workspaces.json (minimal — tokens go in env vars)
  const configEntries = workspaces.map(ws => ({
    name: ws.name,
    team_id: ws.team_id,
  }));

  const config = {
    workspaces: configEntries,
    default: defaultWs.toLowerCase(),
  };

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  console.log(`\nSaved workspaces.json to ${CONFIG_PATH}`);

  // Print env var summary
  console.log('\n' + '\u2500'.repeat(60));
  console.log('Environment Variables');
  console.log('\u2500'.repeat(60));
  console.log('\nAdd these to your .mcp.json env block or shell environment:\n');

  for (const ws of workspaces) {
    const prefix = envPrefix(ws.name);
    if (ws.botToken) {
      console.log(`  SLACK_TOKEN_${prefix}_BOT=${ws.botToken}`);
    } else {
      console.log(`  SLACK_TOKEN_${prefix}_BOT=<paste-bot-token-here>`);
    }
    if (ws.userToken) {
      console.log(`  SLACK_TOKEN_${prefix}_USER=${ws.userToken}`);
    } else {
      console.log(`  # SLACK_TOKEN_${prefix}_USER=<paste-user-token-here>  (optional)`);
    }
    console.log('');
  }

  console.log('Example .mcp.json snippet:');
  console.log('  {');
  console.log('    "mcpServers": {');
  console.log('      "slack": {');
  console.log('        "command": "npx",');
  console.log('        "args": ["tsx", "src/server.ts"],');
  console.log('        "env": {');

  const envLines: string[] = [];
  for (const ws of workspaces) {
    const prefix = envPrefix(ws.name);
    envLines.push(`          "SLACK_TOKEN_${prefix}_BOT": "${ws.botToken || '<paste-bot-token>'}"`);
    if (ws.userToken) {
      envLines.push(`          "SLACK_TOKEN_${prefix}_USER": "${ws.userToken || '<paste-user-token>'}"`);
    }
  }
  console.log(envLines.join(',\n'));

  console.log('        }');
  console.log('      }');
  console.log('    }');
  console.log('  }\n');

  rl.close();
}

async function main() {
  const arg = process.argv[2];

  if (arg === '--check') {
    await checkStatus();
  } else if (arg === '--setup') {
    await setup();
  } else {
    console.log('Usage:');
    console.log('  npx tsx src/auth.ts --check    Health check for all workspace tokens');
    console.log('  npx tsx src/auth.ts --setup    Interactive setup for workspace tokens');
  }
}

main().catch(console.error);
