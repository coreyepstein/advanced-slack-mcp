#!/usr/bin/env node
/**
 * Auth CLI for slack-mcp.
 *
 * Usage:
 *   npx tsx src/auth.ts --check        — Show status of all workspaces
 *   npx tsx src/auth.ts --setup        — Interactive setup: create workspaces.json
 *
 * Slack uses bot tokens (xoxb-) from app installation, not OAuth flow.
 * Get tokens from: https://api.slack.com/apps → Your App → OAuth & Permissions
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { fileURLToPath } from 'url';
import { WebClient } from '@slack/web-api';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(PROJECT_ROOT, 'workspaces.json');

interface WorkspaceEntry {
  name: string;
  team_id: string;
  token: string;
}

async function checkStatus(): Promise<void> {
  if (!fs.existsSync(CONFIG_PATH)) {
    console.log('\nNo workspaces.json found. Run: npx tsx src/auth.ts --setup\n');
    return;
  }

  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
  const workspaces: WorkspaceEntry[] = config.workspaces || [];

  console.log('\nWorkspace Status:');
  console.log('\u2500'.repeat(60));

  for (const ws of workspaces) {
    try {
      const client = new WebClient(ws.token);
      const result = await client.auth.test();

      const icon = result.ok ? '+' : '-';
      console.log(
        `  ${icon} ${ws.name.padEnd(15)} ${(result.team as string || '').padEnd(20)} bot: ${result.user || 'unknown'}`
      );
    } catch (err: any) {
      console.log(
        `  - ${ws.name.padEnd(15)} ERROR: ${err.data?.error || err.message}`
      );
    }
  }

  console.log(`\n  Default: ${config.default}\n`);
}

async function setup(): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (q: string): Promise<string> =>
    new Promise(resolve => rl.question(q, resolve));

  console.log('\n=== Slack MCP Setup ===\n');
  console.log('You need a Slack App with a Bot Token for each workspace.');
  console.log('Create one at: https://api.slack.com/apps\n');
  console.log('Required Bot Token Scopes:');
  console.log('  channels:read, channels:history, chat:write,');
  console.log('  groups:read, groups:history, im:write,');
  console.log('  users:read, users:read.email, files:write,');
  console.log('  reactions:write\n');
  console.log('Optional (for search): search:read (requires User Token)\n');

  const workspaces: WorkspaceEntry[] = [];
  let addMore = true;

  while (addMore) {
    const name = await question('Workspace name (e.g. "voyage"): ');
    const token = await question('Bot token (xoxb-...): ');

    if (!token.startsWith('xoxb-')) {
      console.log('Warning: Token should start with xoxb- for bot tokens.\n');
    }

    // Validate token
    try {
      const client = new WebClient(token);
      const result = await client.auth.test();
      console.log(`  Connected to: ${result.team} as ${result.user}`);

      workspaces.push({
        name: name.toLowerCase(),
        team_id: (result.team_id as string) || '',
        token,
      });
    } catch (err: any) {
      console.log(`  Error: ${err.data?.error || err.message}`);
      console.log('  Token saved anyway — fix it later.\n');

      workspaces.push({
        name: name.toLowerCase(),
        team_id: '',
        token,
      });
    }

    const more = await question('\nAdd another workspace? (y/n): ');
    addMore = more.toLowerCase() === 'y';
  }

  if (workspaces.length === 0) {
    console.log('No workspaces configured.');
    rl.close();
    return;
  }

  const defaultWs = workspaces.length === 1
    ? workspaces[0].name
    : await question(`\nDefault workspace (${workspaces.map(w => w.name).join(', ')}): `);

  const config = {
    workspaces,
    default: defaultWs.toLowerCase(),
  };

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  console.log(`\nSaved to ${CONFIG_PATH}`);
  console.log('You can now add slack-mcp to your .mcp.json\n');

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
    console.log('  npx tsx src/auth.ts --check    Check workspace connections');
    console.log('  npx tsx src/auth.ts --setup    Interactive setup');
  }
}

main().catch(console.error);
