import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

export interface WorkspaceConfig {
  name: string;
  team_id: string;
  /** @deprecated Use botToken/userToken via env vars instead. Kept for backward compat. */
  token?: string;
  botToken?: string;
  userToken?: string;
}

interface RawWorkspaceConfig {
  name: string;
  team_id: string;
  /** @deprecated Inline token for backward compat. Use env vars instead. */
  token?: string;
}

interface RawConfig {
  workspaces: RawWorkspaceConfig[];
  default: string;
}

interface Config {
  workspaces: WorkspaceConfig[];
  default: string;
}

let _config: Config | null = null;

/**
 * Derive the env var prefix from a workspace name.
 * e.g. "voyage" → "VOYAGE", "my-team" → "MY_TEAM"
 */
export function envPrefix(name: string): string {
  return name.toUpperCase().replace(/[^A-Z0-9]/g, '_');
}

/**
 * Resolve tokens for a workspace from env vars, falling back to inline token.
 *
 * Env var convention:
 *   SLACK_TOKEN_{NAME_UPPER}_BOT  → botToken
 *   SLACK_TOKEN_{NAME_UPPER}_USER → userToken
 *
 * If neither env var is set, the legacy inline `token` field is mapped to botToken.
 */
function resolveTokens(raw: RawWorkspaceConfig): WorkspaceConfig {
  const prefix = envPrefix(raw.name);
  const envBot = process.env[`SLACK_TOKEN_${prefix}_BOT`];
  const envUser = process.env[`SLACK_TOKEN_${prefix}_USER`];

  const botToken = envBot || raw.token || undefined;
  const userToken = envUser || undefined;

  return {
    name: raw.name,
    team_id: raw.team_id,
    // Backward compat: token mirrors botToken so existing ws.token callers still work
    token: botToken,
    botToken,
    userToken,
  };
}

function loadConfig(): Config {
  if (_config) return _config;

  const configPath = path.join(PROJECT_ROOT, 'workspaces.json');
  if (!fs.existsSync(configPath)) {
    throw new Error(
      'workspaces.json not found. Copy workspaces.example.json to workspaces.json and add your workspace tokens.'
    );
  }

  const raw: RawConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

  _config = {
    workspaces: raw.workspaces.map(resolveTokens),
    default: raw.default,
  };

  return _config;
}

export function getWorkspaces(): WorkspaceConfig[] {
  return loadConfig().workspaces;
}

export function getDefaultWorkspace(): string {
  return loadConfig().default;
}

/**
 * Resolve a workspace name to a WorkspaceConfig.
 * Accepts: name (e.g. "voyage"), team_id, or partial match.
 */
export function resolveWorkspace(input?: string): WorkspaceConfig {
  const config = loadConfig();

  if (!input) {
    return config.workspaces.find(w => w.name === config.default)!;
  }

  const lower = input.toLowerCase();

  // Exact name match
  const byName = config.workspaces.find(w => w.name.toLowerCase() === lower);
  if (byName) return byName;

  // Exact team_id match
  const byTeamId = config.workspaces.find(w => w.team_id === input);
  if (byTeamId) return byTeamId;

  // Partial name match
  const byPartial = config.workspaces.find(w => w.name.toLowerCase().includes(lower));
  if (byPartial) return byPartial;

  throw new Error(
    `Unknown workspace: "${input}". Valid workspaces: ${config.workspaces.map(w => w.name).join(', ')}`
  );
}

/**
 * Return the best available token for a workspace.
 *
 * @param ws      - Resolved workspace config
 * @param prefer  - Which token type to prefer ('user' or 'bot')
 * @returns The selected token string
 * @throws If no token of any type is available
 */
export function getEffectiveToken(ws: WorkspaceConfig, prefer: 'user' | 'bot' = 'bot'): string {
  if (prefer === 'user') {
    const token = ws.userToken || ws.botToken;
    if (token) return token;
  } else {
    const token = ws.botToken || ws.userToken;
    if (token) return token;
  }

  throw new Error(
    `No token available for workspace "${ws.name}". ` +
    `Set SLACK_TOKEN_${envPrefix(ws.name)}_BOT and/or SLACK_TOKEN_${envPrefix(ws.name)}_USER environment variables.`
  );
}
