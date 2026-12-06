import { homedir } from 'node:os'
import { join } from 'node:path'
import { givenEachStart, removeTreeKeepingLinkTargets } from '../acp/launch/acp-instructions'
import { writeConfigDirWithInstructions } from '../acp/launch/config-dir-instructions-file'

// FreeHand reads its home's AGENTS.md as user instructions and keeps sessions under its home's
// `sessions`; a chat gets a home of its own that links the user's, so those sessions reopen here.
export const deliverFreehandInstructions = givenEachStart(async ({ text, emptyFolder, env }) => {
  const folder = await emptyFolder()
  const release = () => removeTreeKeepingLinkTargets(folder)
  const source =
    env.FREEHANDTS_HOME?.trim() ||
    join(env.HOME?.trim() || env.USERPROFILE?.trim() || homedir(), '.freehandts')
  await writeConfigDirWithInstructions(folder, source, text).catch(async (error: unknown) => {
    await release()
    throw error
  })
  return { env: { FREEHANDTS_HOME: folder }, release }
})
