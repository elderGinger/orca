import { dialog, type BrowserWindow, type MessageBoxOptions } from 'electron'
import { recordDurableCrashBreadcrumb } from '../../crash-reporting/breadcrumbs/durable-crash-breadcrumb'
import { translateMain } from '../../i18n/main-i18n'
import { reloadWithRendererCheckpoint } from '../renderer-relays/native-unload-coordinator'
import { forceRepaint } from '../main-window/main-window-visual-lifecycle'
import {
  createRendererUnresponsiveRecovery,
  type UnresponsivePromptChoice
} from './renderer-unresponsive-recovery-controller'

const PROBE_DEADLINE_MS = 2_000

/** Runs inside the renderer: records what owns hit-testing, then clears the one known stale lock. */
const PROBE_SCRIPT = `(() => {
  const describe = (element) => {
    if (!element) return 'none'
    const slot = element.getAttribute && element.getAttribute('data-slot')
    return element.tagName.toLowerCase() + (slot ? '[' + slot + ']' : '')
  }
  const openModals = Array.from(
    document.querySelectorAll('[data-slot$="-content"],[data-slot$="-overlay"]')
  )
    .filter((element) => element.getAttribute('data-state') === 'open')
    .filter((element) => {
      if (typeof element.checkVisibility !== 'function') return element.getClientRects().length > 0
      return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    })
    .map((element) => describe(element))
  const bodyPointerEvents = getComputedStyle(document.body).pointerEvents
  let healed = false
  if (bodyPointerEvents === 'none' && openModals.length === 0) {
    document.body.style.pointerEvents = ''
    healed = true
  }
  const center = document.elementFromPoint(
    Math.floor(window.innerWidth / 2),
    Math.floor(window.innerHeight / 2)
  )
  return {
    visibilityState: document.visibilityState,
    hasFocus: document.hasFocus(),
    viewport: String(window.innerWidth) + 'x' + String(window.innerHeight),
    bodyPointerEvents,
    centerElement: describe(center),
    openModals: openModals.slice(0, 5).join(','),
    healed
  }
})()`

function unresponsivePromptOptions(): MessageBoxOptions {
  return {
    type: 'warning',
    buttons: [
      translateMain('rendererUnresponsive.reload', 'Reload Window'),
      translateMain('rendererUnresponsive.wait', 'Wait')
    ],
    defaultId: 0,
    cancelId: 1,
    title: translateMain('rendererUnresponsive.title', 'Orca window is not responding'),
    message: translateMain(
      'rendererUnresponsive.message',
      'The Orca window stopped responding to clicks and keys.'
    ),
    detail: translateMain(
      'rendererUnresponsive.detail',
      'Reload the window to restore it. Orca reopens your tabs, terminals and agent sessions after a reload.'
    )
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {}
}

function probeWithDeadline(webContents: Electron.WebContents): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('probe timed out')), PROBE_DEADLINE_MS)
    webContents
      .executeJavaScript(PROBE_SCRIPT, true)
      .then((result: unknown) => resolve(asRecord(result)), reject)
      .finally(() => clearTimeout(timer))
  })
}

export function installRendererUnresponsiveRecovery(args: {
  mainWindow: BrowserWindow
  isWindowClosing: () => boolean
  isQuitting: () => boolean
}): { dispose: () => void } {
  const { isWindowClosing, isQuitting, mainWindow } = args
  const webContents = mainWindow.webContents
  const isEligible = (): boolean =>
    !isWindowClosing() &&
    !isQuitting() &&
    !mainWindow.isDestroyed() &&
    !webContents.isDestroyed() &&
    !webContents.isDevToolsOpened()

  const recovery = createRendererUnresponsiveRecovery({
    isEligible,
    shouldPrompt: () =>
      !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused(),
    // Nudge the compositor before probing: a stalled frame pipeline can be what holds input acks.
    probe: () => {
      forceRepaint(mainWindow)
      return probeWithDeadline(webContents)
    },
    prompt: async (): Promise<UnresponsivePromptChoice> => {
      const { response } = await dialog.showMessageBox(mainWindow, unresponsivePromptOptions())
      return response === 0 ? 'reload' : 'wait'
    },
    reload: () => {
      void reloadWithRendererCheckpoint(webContents).catch(() => {})
    },
    log: (name, data) => recordDurableCrashBreadcrumb(name, data)
  })

  const onUnresponsive = (): void => recovery.handleUnresponsive()
  const onResponsive = (): void => recovery.handleResponsive()
  mainWindow.on('unresponsive', onUnresponsive)
  mainWindow.on('responsive', onResponsive)
  // A reload replaces the document the wedge belonged to; re-arm for the next episode.
  const onDocumentLoaded = (): void => recovery.handleResponsive()
  webContents.on('did-finish-load', onDocumentLoaded)

  return {
    dispose: () => {
      recovery.dispose()
      // 'closed' can arrive after teardown; destroyed emitters already dropped these listeners.
      if (!mainWindow.isDestroyed()) {
        mainWindow.removeListener('unresponsive', onUnresponsive)
        mainWindow.removeListener('responsive', onResponsive)
      }
      if (!webContents.isDestroyed()) {
        webContents.removeListener('did-finish-load', onDocumentLoaded)
      }
    }
  }
}
