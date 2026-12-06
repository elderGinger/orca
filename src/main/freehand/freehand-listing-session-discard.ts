import { readFile, realpath, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { AcpListingSession } from '../acp/discovery/acp-model-discovery-policy'

// A listing session's id is a timestamp and a short hex suffix; anything else is never removed.
const SESSION_ID = /^\d{8}-\d{6}-[0-9a-f]{6}$/
const sessionJson = lazyZodSchema(() => z.looseObject({ cwd: z.string().min(1) }))

async function canonical(path: string): Promise<string> {
  return realpath(path).catch(() => resolve(path))
}

/** FreeHandTS cannot delete sessions over ACP, so a listing session is removed from disk after
 *  exit only when its `session.json` proves it ran in the listing's private folder. */
export async function discardFreehandListingSession({
  sessionId,
  cwd,
  accountHomePath
}: AcpListingSession): Promise<void> {
  if (!SESSION_ID.test(sessionId) || !cwd) {
    return
  }
  const dir = join(accountHomePath, 'sessions', sessionId)
  const raw = await readFile(join(dir, 'session.json'), 'utf8').catch(() => null)
  if (raw === null) {
    return
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return
  }
  const session = sessionJson.safeParse(parsed)
  if (!session.success) {
    return
  }
  const [recorded, listing] = await Promise.all([canonical(session.data.cwd), canonical(cwd)])
  if (recorded !== listing) {
    return
  }
  await rm(dir, { recursive: true, force: true })
}
