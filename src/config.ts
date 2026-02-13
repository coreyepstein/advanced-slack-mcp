import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

export interface WorkspaceConfig {
  name: string;
  team_id: string;
  token: string;
}

interface Config {
  workspaces: WorkspaceConfig[];
  default: string;
}

let _config: Config | null = null;

function loadConfig(): Config {
  if (_config) return _config;

  const configPath = path.join(PROJECT_ROOT, 'workspaces.json');
  if (!fs.existsSync(configPath)) {
    throw new Error(
      'workspaces.json not found. Copy workspaces.example.json to workspaces.json and add your workspace tokens.'
    );
  }

  _config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  return _config!;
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
