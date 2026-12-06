import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createRendererUnresponsiveRecovery,
  UNRESPONSIVE_PROBE_DELAY_MS,
  UNRESPONSIVE_PROMPT_DELAY_MS
} from './renderer-unresponsive-recovery-controller'

function makeDeps(
  overrides: Partial<Parameters<typeof createRendererUnresponsiveRecovery>[0]> = {}
) {
  return {
    isEligible: vi.fn(() => true),
    shouldPrompt: vi.fn(() => true),
    probe: vi.fn(async () => ({ bodyPointerEvents: 'none' })),
    prompt: vi.fn(async () => 'reload' as const),
    reload: vi.fn(),
    log: vi.fn(),
    ...overrides
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('renderer unresponsive recovery', () => {
  it('probes first, then reloads only when the user picks Reload', async () => {
    const deps = makeDeps()
    const recovery = createRendererUnresponsiveRecovery(deps)
    recovery.handleUnresponsive()

    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_PROBE_DELAY_MS)
    expect(deps.probe).toHaveBeenCalledTimes(1)
    expect(deps.prompt).not.toHaveBeenCalled()
    expect(deps.log).toHaveBeenCalledWith(
      'renderer_unresponsive_probe',
      expect.objectContaining({ probe: 'ok' })
    )

    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_PROMPT_DELAY_MS)
    expect(deps.prompt).toHaveBeenCalledTimes(1)
    expect(deps.reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload when the user waits', async () => {
    const deps = makeDeps({ prompt: vi.fn(async () => 'wait' as const) })
    const recovery = createRendererUnresponsiveRecovery(deps)
    recovery.handleUnresponsive()

    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_PROMPT_DELAY_MS)
    expect(deps.prompt).toHaveBeenCalledTimes(1)
    expect(deps.reload).not.toHaveBeenCalled()
  })

  it('cancels the pending probe and prompt once the window responds', async () => {
    const deps = makeDeps()
    const recovery = createRendererUnresponsiveRecovery(deps)
    recovery.handleUnresponsive()
    await vi.advanceTimersByTimeAsync(1_000)
    recovery.handleResponsive()

    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_PROMPT_DELAY_MS * 2)
    expect(deps.probe).not.toHaveBeenCalled()
    expect(deps.prompt).not.toHaveBeenCalled()
    expect(deps.log).toHaveBeenCalledWith(
      'renderer_unresponsive_cleared',
      expect.objectContaining({ durationMs: expect.any(Number) })
    )
  })

  it('keeps one prompt per episode and skips prompting when the window is not promptable', async () => {
    const deps = makeDeps({ shouldPrompt: vi.fn(() => false) })
    const recovery = createRendererUnresponsiveRecovery(deps)
    recovery.handleUnresponsive()
    recovery.handleUnresponsive()

    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_PROMPT_DELAY_MS)
    expect(deps.probe).toHaveBeenCalledTimes(1)
    expect(deps.prompt).not.toHaveBeenCalled()
    expect(deps.reload).not.toHaveBeenCalled()
  })
})
