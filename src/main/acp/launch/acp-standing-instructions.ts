// Standing instructions that ride ACP's own session channels, or refuse to start without them.

import type { InitializeResponse, SystemPrompt } from '../generated/acp-protocol.generated'
import type { AcpInstructionsLaunch } from './acp-instructions'

/** Whether the agent's `initialize` advertises ACP's client-provided system prompt (append mode). */
export function acpTakesSystemPrompt(initialized: InitializeResponse): boolean {
  return initialized.agentCapabilities?.sessionCapabilities?.systemPrompt != null
}

/** What a new session sends for this chat's standing instructions, or a refusal to start: an agent
 *  whose `initialize` lacks the channel it carries never runs the chat without it. */
export function acpSessionStandingInstructions(
  launch: Pick<
    AcpInstructionsLaunch,
    'sessionMeta' | 'sessionMetaOptional' | 'takesSessionMeta' | 'systemPrompt'
  >,
  initialized: InitializeResponse,
  agentName: string
): {
  sessionMeta?: Record<string, unknown>
  sessionMetaRefused: boolean
  systemPrompt?: SystemPrompt
} {
  const sessionMetaRefused = Boolean(
    launch.sessionMeta && launch.takesSessionMeta && !launch.takesSessionMeta(initialized)
  )
  const promptRefused = Boolean(launch.systemPrompt && !acpTakesSystemPrompt(initialized))
  if ((sessionMetaRefused && !launch.sessionMetaOptional) || promptRefused) {
    const version = initialized.agentInfo?.version
    throw new Error(
      `${agentName}${version ? ` ${version}` : ''} cannot take this chat's standing instructions, so it did not start`
    )
  }
  return {
    ...(sessionMetaRefused ? {} : { sessionMeta: launch.sessionMeta }),
    sessionMetaRefused,
    ...(promptRefused ? {} : { systemPrompt: launch.systemPrompt })
  }
}
