import { join } from 'node:path'
import type { AcpLaunchSpec } from '../acp/launch/acp-launch-contract'
import { QODER_ACP_DIALECT } from '../acp/acp-dialects/qoder-dialect'
import { directoryAccountBinding } from '../acp/launch/acp-account-binding'
import { deliverAppendSystemPromptFileInstructions } from '../acp/launch/acp-instructions'
import { agentSessionSetupFor } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import type { StructuredAgentSessionHistory } from '../native-chat/conversation-adoption/structured-agent-cli-conversations'

// Session History does not scan Qoder CN's ~/.qoder-cn store yet, so no terminal row maps onto a chat.
const QODER_CN_SESSION_HISTORY: StructuredAgentSessionHistory = {
  rowAgents: [],
  rowSessionId: (link) => link.handle.nativeId,
  parseResumeArgs: () => null
}

export const QODER_CN_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'qoder-cn',
  command: 'qoderclicn',
  args: () => ['--acp'],
  env: {},
  dialect: QODER_ACP_DIALECT,
  // No authMethod: its only one opens a browser; a saved login or QODERCN_PERSONAL_ACCESS_TOKEN
  // restores at initialize.
  loginCommand: agentSessionSetupFor('qoder-cn')?.loginCommand ?? [],
  // The whole config root: sign-in, settings and sessions.
  account: directoryAccountBinding('QODERCN_CONFIG_DIR', (homePath) => join(homePath, '.qoder-cn')),
  // The native installer links ~/.local/bin on Unix and copies the binary into its folder on Windows.
  installDirectories: ({ homePath }) =>
    process.platform === 'win32'
      ? [join(homePath, '.qoder-cn', 'bin', 'qoderclicn')]
      : [join(homePath, '.local', 'bin')],
  // ACP mode and switching a session to yolo verified on the CN build, 1.1.104.
  minimumVersions: ['1.1.104'],
  // Qoder enforces its own modes, and a new session starts in the user's default, so each start sets one.
  permissionModeConfig: {
    values: { ask: 'default', 'accept-edits': 'acceptEdits', auto: 'auto', 'full-access': 'yolo' }
  },
  // Models follow the account; session discovery deletes its listing session.
  modelDiscovery: { kind: 'session', listingNamesConfiguredModel: false, inPrivateFolder: true },
  instructions: deliverAppendSystemPromptFileInstructions,
  compaction: true,
  compactionInstructions: true,
  transcriptImport: null,
  sessionHistory: QODER_CN_SESSION_HISTORY
}
