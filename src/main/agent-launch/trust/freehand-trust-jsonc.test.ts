import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse as parseJsonc } from 'jsonc-parser'
import { afterEach, describe, expect, it } from 'vitest'
import { markFreehandWorkspaceTrusted } from './agent-trust-presets'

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

describe('markFreehandWorkspaceTrusted', () => {
  it('adds the workspace to projects without disturbing provider settings', async () => {
    const home = makeTempDir('orca-freehand-trust-home-')
    const workspace = makeTempDir('orca-freehand-trust-ws-')
    const configDir = join(home, '.freehand')
    const configPath = join(configDir, 'config.json')
    mkdirSync(configDir, { recursive: true })
    writeFileSync(
      configPath,
      `${JSON.stringify(
        {
          provider: 'openai-chat',
          model: 'deepseek-v4-pro',
          projects: { '/existing/repo': 'untrusted' }
        },
        null,
        2
      )}\n`
    )

    await markFreehandWorkspaceTrusted(workspace, home)

    expect(parseJsonc(readFileSync(configPath, 'utf-8'))).toEqual({
      provider: 'openai-chat',
      model: 'deepseek-v4-pro',
      projects: { '/existing/repo': 'untrusted', [realpathSync.native(workspace)]: 'trusted' }
    })
  })

  it('uses an absolute FREEHAND_HOME and leaves malformed or non-object files untouched', async () => {
    const home = makeTempDir('orca-freehand-trust-home-')
    const freehandHome = join(makeTempDir('orca-freehand-trust-override-'), 'nested')
    const workspace = makeTempDir('orca-freehand-trust-ws-')
    const configPath = join(freehandHome, 'config.json')

    await markFreehandWorkspaceTrusted(workspace, home, { FREEHAND_HOME: freehandHome })
    expect(parseJsonc(readFileSync(configPath, 'utf-8'))).toEqual({
      projects: { [realpathSync.native(workspace)]: 'trusted' }
    })

    writeFileSync(configPath, '{ "projects": [\n')
    await markFreehandWorkspaceTrusted(workspace, home, { FREEHAND_HOME: freehandHome })
    expect(readFileSync(configPath, 'utf-8')).toBe('{ "projects": [\n')

    writeFileSync(configPath, '{"projects": ["not-a-map"]}\n')
    await markFreehandWorkspaceTrusted(workspace, home, { FREEHAND_HOME: freehandHome })
    expect(readFileSync(configPath, 'utf-8')).toBe('{"projects": ["not-a-map"]}\n')
  })
})
