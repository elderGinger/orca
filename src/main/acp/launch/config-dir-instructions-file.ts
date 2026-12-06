// A chat's own copy of an agent's config folder: every entry linked to the user's, plus an
// instructions file carrying the user's own text and Orca's.

import { link, lstat, readFile, readdir, stat, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { copyPath } from '../../../shared/copy-path'

/** Links a user's entry, never copying through a link of theirs: as `mirrorEntry`, without blocking. */
async function linkEntry(source: string, target: string): Promise<void> {
  const stats = await lstat(source)
  const directory = !stats.isSymbolicLink() && stats.isDirectory()
  if (process.platform !== 'win32') {
    await symlink(source, target, directory ? 'dir' : 'file')
    return
  }
  if (directory) {
    await symlink(source, target, 'junction')
    return
  }
  await link(source, target).catch(() =>
    copyPath(source, target, { force: false, errorOnExist: true })
  )
}

// Followed: a dotfiles setup often links the whole config folder.
async function isDirectory(path: string): Promise<boolean> {
  return stat(path).then(
    (stats) => stats.isDirectory(),
    () => false
  )
}

/** Fills the empty `folder` with links to `source`'s entries and an `instructionsFileName` holding
 *  the user's own global instructions, then `text`. Links keep the user's edits live and send the
 *  agent's own writes to their files. */
export async function writeConfigDirWithInstructions(
  folder: string,
  source: string,
  text: string,
  instructionsFileName = 'AGENTS.md'
): Promise<void> {
  const sourceExists = await isDirectory(source)
  // Read by the exact name, as the agent does, so the filesystem decides whether `agents.md` counts.
  const own = sourceExists
    ? await readFile(join(source, instructionsFileName), 'utf8').catch(() => null)
    : null
  const combined = [own?.trim(), text].filter((part) => part).join('\n\n')
  // Written before any link: an entry whose name folds onto it (`agents.md` on a case-insensitive
  // volume) then collides instead of sending this write into the user's file.
  await writeFile(join(folder, instructionsFileName), `${combined}\n`, {
    mode: 0o600,
    flag: 'wx'
  })
  if (!sourceExists) {
    return
  }
  for (const name of await readdir(source)) {
    if (name === instructionsFileName) {
      continue
    }
    await linkEntry(join(source, name), join(folder, name)).catch((error: unknown) => {
      const code = error instanceof Error && 'code' in error ? error.code : undefined
      const collides = code === 'EEXIST' || code === 'ERR_FS_CP_EEXIST'
      if (!collides || name.toLowerCase() !== instructionsFileName.toLowerCase()) {
        throw error
      }
    })
  }
}
