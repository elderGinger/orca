import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { discardFreehandListingSession } from './freehand-listing-session-discard'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function makeSession(accountHome: string, id: string, cwd: string): string {
  const dir = join(accountHome, 'sessions', id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'session.json'), JSON.stringify({ id, cwd }))
  return dir
}

const SESSION_ID = '20261206-152152-d3c609'

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('discardFreehandListingSession', () => {
  it('removes a session that ran in the listing folder', async () => {
    const accountHome = makeTempDir('orca-freehand-discard-')
    const listing = makeTempDir('orca-freehand-listing-')
    const dir = makeSession(accountHome, SESSION_ID, listing)

    await discardFreehandListingSession({
      sessionId: SESSION_ID,
      cwd: listing,
      accountHomePath: accountHome,
      runAgent: () => Promise.reject(new Error('no agent runs'))
    })

    expect(existsSync(dir)).toBe(false)
  })

  it('keeps a session that ran elsewhere and any id that is not one', async () => {
    const accountHome = makeTempDir('orca-freehand-discard-keep-')
    const listing = makeTempDir('orca-freehand-listing-keep-')
    const elsewhere = makeSession(accountHome, SESSION_ID, makeTempDir('orca-freehand-elsewhere-'))
    const escapeDir = join(accountHome, 'sessions', 'keep')
    mkdirSync(escapeDir)

    await discardFreehandListingSession({
      sessionId: '..',
      cwd: listing,
      accountHomePath: accountHome,
      runAgent: () => Promise.reject(new Error('no agent runs'))
    })
    await discardFreehandListingSession({
      sessionId: SESSION_ID,
      cwd: listing,
      accountHomePath: accountHome,
      runAgent: () => Promise.reject(new Error('no agent runs'))
    })

    expect(existsSync(elsewhere)).toBe(true)
    expect(existsSync(escapeDir)).toBe(true)
  })
})
