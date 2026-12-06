import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { deliverFreehandInstructions } from './freehand-instructions-delivery'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function deliveryInput(folder: string, home: string) {
  return {
    text: 'ORCA RULES',
    file: () => Promise.reject(new Error('freehand delivery writes no file')),
    folder: () => Promise.reject(new Error('freehand delivery writes no folder file')),
    emptyFolder: async () => folder,
    env: { HOME: home },
    cwd: folder,
    version: '0.1.2'
  }
}

describe('deliverFreehandInstructions', () => {
  it('links the user home into a chat home whose AGENTS.md carries both texts', async () => {
    const home = makeTempDir('orca-freehand-instructions-home-')
    const userHome = join(home, '.freehandts')
    mkdirSync(join(userHome, 'sessions', 'saved'), { recursive: true })
    writeFileSync(join(userHome, 'sessions', 'saved', 'transcript.json'), '{}\n')
    writeFileSync(join(userHome, 'AGENTS.md'), 'USER RULES\n')
    writeFileSync(join(userHome, 'auth.json'), '{"api_keys":{"DEEPSEEK_API_KEY":"k"}}', {
      mode: 0o600
    })
    writeFileSync(join(userHome, 'config.json'), '{"provider":"openai-chat"}\n')

    const folder = makeTempDir('orca-freehand-chat-home-')

    const launch = await deliverFreehandInstructions.launch(deliveryInput(folder, home))

    expect(launch?.env).toEqual({ FREEHANDTS_HOME: folder })
    expect(readFileSync(join(folder, 'AGENTS.md'), 'utf8')).toBe('USER RULES\n\nORCA RULES\n')
    if (process.platform !== 'win32') {
      expect(statSync(join(folder, 'AGENTS.md')).mode & 0o777).toBe(0o600)
      expect(lstatSync(join(folder, 'auth.json')).isSymbolicLink()).toBe(true)
    }
    // Sessions stay the user's own, so a chat reopened later finds what it wrote there.
    expect(lstatSync(join(folder, 'sessions')).isSymbolicLink()).toBe(true)
    expect(readFileSync(join(folder, 'sessions', 'saved', 'transcript.json'), 'utf8')).toBe('{}\n')

    await launch?.release?.()

    expect(() => statSync(folder)).toThrow()
    expect(readFileSync(join(userHome, 'sessions', 'saved', 'transcript.json'), 'utf8')).toBe(
      '{}\n'
    )
    expect(readFileSync(join(userHome, 'AGENTS.md'), 'utf8')).toBe('USER RULES\n')
  })

  it('starts from Orca text alone when the user has no Freehand home', async () => {
    const home = makeTempDir('orca-freehand-instructions-empty-')
    const folder = makeTempDir('orca-freehand-chat-empty-')

    const launch = await deliverFreehandInstructions.launch(deliveryInput(folder, home))

    expect(readFileSync(join(folder, 'AGENTS.md'), 'utf8')).toBe('ORCA RULES\n')
    expect(launch?.env).toEqual({ FREEHANDTS_HOME: folder })
  })
})
