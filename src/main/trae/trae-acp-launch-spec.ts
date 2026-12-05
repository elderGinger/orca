import { join } from 'node:path'

import type { AcpLaunchSpec } from '../acp/launch/acp-launch-contract'
import { TRAE_ACP_DIALECT } from '../acp/acp-dialects/trae-dialect'
import { directoryAccountBinding } from '../acp/launch/acp-account-binding'
import { windowsLocalAppDataBinDirectories } from '../acp/launch/acp-windows-install-directories'
import { deliverTraeInstructions } from '../acp/launch/acp-instructions'
import { agentSessionSetupFor } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import type { StructuredAgentSessionHistory } from '../native-chat/conversation-adoption/structured-agent-cli-conversations'

// ACP sessions are not listed as terminal rows, so no CLI resume maps onto one.
const TRAE_SESSION_HISTORY: StructuredAgentSessionHistory = {
  rowAgents: [],
  rowSessionId: (link) => link.handle.nativeId,
  parseResumeArgs: () => null
}

/** `traecli acp serve` serves standard ACP v1 over stdio; the TUI stays the terminal surface.
 *  A session's standing instructions ride ACP's own `systemPrompt`, which Trae keeps with the
 *  session, so a reopened chat keeps the preamble it began with. */
export const TRAE_ACP_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'trae',
  command: 'traecli',
  args: () => ['acp', 'serve'],
  env: {},
  dialect: TRAE_ACP_DIALECT,
  loginCommand: agentSessionSetupFor('trae')?.loginCommand ?? [],
  // Sign-in and sessions live under TRAE_HOME, which a chat must pin like the TUI does.
  account: directoryAccountBinding('TRAE_HOME', (homePath) => join(homePath, '.trae')),
  // The official installers' default locations.
  installDirectories: ({ env, homePath }) =>
    process.platform === 'win32'
      ? windowsLocalAppDataBinDirectories(env, homePath, join('Programs', 'TraeCLI'))
      : [join(homePath, '.local', 'bin')],
  // Trae enforces its own modes: Auto routes eligible approvals through its reviewer, and Full
  // Access is its bypass_permissions mode.
  permissionModeConfig: {
    values: { ask: 'default', auto: 'auto', 'full-access': 'bypass_permissions' }
  },
  // Only a session lists models, and ACP has no session/delete to remove a listing session.
  modelDiscovery: {
    kind: 'unavailable',
    reason: 'Trae lists its models only inside a chat'
  },
  compaction: true,
  // ACP's `systemPrompt`, appended to Trae's own instructions, and kept with the session.
  instructions: deliverTraeInstructions,
  transcriptImport: null,
  sessionHistory: TRAE_SESSION_HISTORY,
  // Every ACP session persists in the user's TRAE CLI history, so no naming task runs.
  keepsEverySession: true
}
