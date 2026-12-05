import type { AcpDialect } from './acp-dialect'

// Trae lists skills among its commands, each with this input hint whatever its own.
const SKILL_INPUT_HINT = 'optional skill instructions'

/** Trae's bridge already speaks standard updates, tool calls and permission requests. */
export const TRAE_ACP_DIALECT: AcpDialect = {
  skillDescription: ({ description, input }) =>
    input?.hint === SKILL_INPUT_HINT ? description : null,
  // Orca owns sign-in; /logout would strand the chat's credentials.
  withheldCommands: ['logout']
}
