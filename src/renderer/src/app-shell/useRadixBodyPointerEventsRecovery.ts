import { useEffect } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'

const ACTIVE_MODAL_SELECTOR = [
  '[data-slot="dialog-content"]',
  '[data-slot="dialog-overlay"]',
  '[data-slot="sheet-content"]',
  '[data-slot="sheet-overlay"]',
  '[data-slot="alert-dialog-content"]',
  '[data-slot="alert-dialog-overlay"]',
  '[data-slot="command-dialog-content"]'
]
  .map((selector) => `${selector}[data-state="open"]`)
  .join(',')

/** Painted, not merely mounted: a hidden open layer must not hold the body lock forever. */
function isPainted(element: Element): boolean {
  if (!(element instanceof HTMLElement)) {
    return false
  }
  if (typeof element.checkVisibility === 'function') {
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }
  const style = element.ownerDocument.defaultView?.getComputedStyle(element)
  return (
    style?.display !== 'none' &&
    style?.visibility !== 'hidden' &&
    element.getClientRects().length > 0
  )
}

function hasPaintedModal(): boolean {
  return Array.from(document.querySelectorAll(ACTIVE_MODAL_SELECTOR)).some(isPainted)
}

/** Radix leaves `pointer-events: none` on <body> when a modal unmounts mid-transition. */
function clearStaleBodyPointerEvents(): void {
  if (document.body.style.pointerEvents !== 'none' || hasPaintedModal()) {
    return
  }
  document.body.style.pointerEvents = ''
}

export function useRadixBodyPointerEventsRecovery(): void {
  useEffect(() => {
    let frameId: number | null = null

    const scheduleRecovery = (): void => {
      if (frameId !== null) {
        return
      }
      frameId = requestAnimationFrame(() => {
        frameId = null
        clearStaleBodyPointerEvents()
      })
    }

    scheduleRecovery()

    // Why also poll and listen: rAF pauses while the window is occluded/minimized, exactly when a
    // stale lock would otherwise strand input until the next paint. The poll pauses while hidden and
    // runs again as soon as the window becomes visible.
    const stopInterval = installWindowVisibilityInterval({
      run: clearStaleBodyPointerEvents,
      intervalMs: 500
    })
    const onWake = (): void => clearStaleBodyPointerEvents()
    window.addEventListener('focus', onWake)
    document.addEventListener('visibilitychange', onWake)

    const observer = new MutationObserver(scheduleRecovery)
    // Observe body styles and portal removal to release pointer-events locks Radix leaves after modal unmount.
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style'],
      childList: true,
      subtree: true
    })

    return () => {
      observer.disconnect()
      stopInterval()
      window.removeEventListener('focus', onWake)
      document.removeEventListener('visibilitychange', onWake)
      if (frameId !== null) {
        cancelAnimationFrame(frameId)
      }
    }
  }, [])
}
