import type { CrashReportBreadcrumbData } from '../../../shared/crash-reporting/crash-reporting'

/** Waits long enough that a healthy renderer's timer tick proves input is not merely busy. */
export const UNRESPONSIVE_PROBE_DELAY_MS = 4_000
export const UNRESPONSIVE_PROMPT_DELAY_MS = 10_000

export type UnresponsivePromptChoice = 'reload' | 'wait'

export type UnresponsiveRecoveryDeps = {
  isEligible: () => boolean
  shouldPrompt: () => boolean
  probe: () => Promise<Record<string, unknown>>
  prompt: () => Promise<UnresponsivePromptChoice>
  reload: () => void
  log: (name: string, data: CrashReportBreadcrumbData) => void
  now?: () => number
  setTimeout?: (callback: () => void, ms: number) => ReturnType<typeof setTimeout>
  clearTimeout?: (id: ReturnType<typeof setTimeout>) => void
}

export type RendererUnresponsiveRecovery = {
  handleUnresponsive: () => void
  handleResponsive: () => void
  dispose: () => void
}

/**
 * A wedged window can ignore input while its processes stay alive, so a renderer-side timer is no
 * proof of health. Probe for evidence, then offer a native Reload the web page cannot swallow.
 */
export function createRendererUnresponsiveRecovery(
  deps: UnresponsiveRecoveryDeps
): RendererUnresponsiveRecovery {
  const now = deps.now ?? Date.now
  const setTimer = deps.setTimeout ?? ((callback, ms) => setTimeout(callback, ms))
  const clearTimer = deps.clearTimeout ?? ((id) => clearTimeout(id))
  let probeTimer: ReturnType<typeof setTimeout> | null = null
  let promptTimer: ReturnType<typeof setTimeout> | null = null
  let startedAt: number | null = null
  let prompting = false
  let disposed = false

  const cancelTimers = (): void => {
    if (probeTimer !== null) {
      clearTimer(probeTimer)
      probeTimer = null
    }
    if (promptTimer !== null) {
      clearTimer(promptTimer)
      promptTimer = null
    }
  }

  const runProbe = (): void => {
    probeTimer = null
    if (disposed || !deps.isEligible()) {
      return
    }
    void deps
      .probe()
      .then((result) => deps.log('renderer_unresponsive_probe', { probe: 'ok', ...result }))
      .catch(() => deps.log('renderer_unresponsive_probe', { probe: 'unreachable' }))
  }

  const runPrompt = (): void => {
    promptTimer = null
    if (disposed || prompting || !deps.isEligible() || !deps.shouldPrompt()) {
      return
    }
    prompting = true
    void deps
      .prompt()
      .then((choice) => {
        deps.log('renderer_unresponsive_prompt_answer', { choice })
        if (choice === 'reload' && deps.isEligible()) {
          deps.reload()
        }
      })
      .catch(() => {})
      .finally(() => {
        prompting = false
      })
  }

  return {
    handleUnresponsive: () => {
      if (disposed || startedAt !== null) {
        return
      }
      startedAt = now()
      probeTimer = setTimer(runProbe, UNRESPONSIVE_PROBE_DELAY_MS)
      promptTimer = setTimer(runPrompt, UNRESPONSIVE_PROMPT_DELAY_MS)
    },
    handleResponsive: () => {
      if (startedAt === null) {
        return
      }
      const durationMs = now() - startedAt
      startedAt = null
      cancelTimers()
      deps.log('renderer_unresponsive_cleared', { durationMs })
    },
    dispose: () => {
      disposed = true
      cancelTimers()
    }
  }
}
