import { join } from 'node:path'
import type { AcpDialect } from '../acp/acp-dialects/acp-dialect'
import { directoryAccountBinding } from '../acp/launch/acp-account-binding'
import type { AcpLaunchSpec } from '../acp/launch/acp-launch-contract'
import { deliverFreehandInstructions } from './freehand-instructions-delivery'
import { discardFreehandListingSession } from './freehand-listing-session-discard'
import { agentSessionSetupFor } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import type { StructuredAgentSessionHistory } from '../native-chat/conversation-adoption/structured-agent-cli-conversations'

// FreehandTS implements ACP v1 itself, so no dialect fixes beyond effort menus: its session
// reports one thought_level select, so the listing switches each model to prove that model's.
const FREEHAND_ACP_DIALECT: AcpDialect = { probesModelEfforts: true }

// Orca does not scan FreeHand's session store yet, so no terminal row maps onto a chat.
const FREEHAND_SESSION_HISTORY: StructuredAgentSessionHistory = {
  rowAgents: [],
  rowSessionId: (link) => link.handle.nativeId,
  parseResumeArgs: () => null
}

function freehandHome(env: Readonly<Record<string, string>>, homePath: string): string {
  return env.FREEHANDTS_HOME?.trim() || join(homePath, '.freehandts')
}

export const FREEHAND_ACP_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'freehand',
  command: 'freehandts',
  // The terminal agent's Command setting runs the Python `freehand`, not this ACP server.
  ignoreAgentCommandSetting: true,
  args: () => ['acp'],
  env: {},
  dialect: FREEHAND_ACP_DIALECT,
  loginCommand: agentSessionSetupFor('freehand')?.loginCommand ?? [],
  account: directoryAccountBinding('FREEHANDTS_HOME', (homePath) => join(homePath, '.freehandts')),
  // npm's global bin: the Homebrew and system prefixes on Unix, %APPDATA%\npm on Windows.
  installDirectories: ({ env, homePath }) =>
    process.platform === 'win32'
      ? [join(env.APPDATA?.trim() || join(homePath, 'AppData', 'Roaming'), 'npm')]
      : [join(homePath, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'],
  minimumVersions: ['0.1.2'],
  // Models come from a session's own config options; its listing session is deleted afterwards.
  // Its options are the current model plus models.json, so list when the picker opens.
  modelDiscovery: {
    kind: 'session',
    listingNamesConfiguredModel: false,
    inPrivateFolder: true,
    listsOnDemand: true,
    discardSession: discardFreehandListingSession
  },
  modelConfigFiles: ({ env, homePath }) => {
    const home = freehandHome(env, homePath)
    return [join(home, 'config.json'), join(home, 'models.json')]
  },
  // Its ACP server ignores the MCP servers a session passes, so a bot's own tools never arrive.
  botToolsOff:
    'Freehand does not connect the tools Orca passes to a session; add them with `freehandts mcp add`.',
  instructions: deliverFreehandInstructions,
  transcriptImport: null,
  sessionHistory: FREEHAND_SESSION_HISTORY,
  // Its ACP has load and resume but no delete; sessions live in the user's own store.
  keepsEverySession: true
}
