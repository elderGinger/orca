// @vitest-environment happy-dom

import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRadixBodyPointerEventsRecovery } from './useRadixBodyPointerEventsRecovery'

function Harness(): null {
  useRadixBodyPointerEventsRecovery()
  return null
}

function addOpenModal(painted: boolean): HTMLElement {
  const modal = document.createElement('div')
  modal.setAttribute('data-slot', 'dialog-content')
  modal.setAttribute('data-state', 'open')
  modal.checkVisibility = () => painted
  document.body.appendChild(modal)
  return modal
}

function flushInterval(): void {
  act(() => {
    vi.advanceTimersByTime(500)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  document.body.innerHTML = ''
  document.body.style.pointerEvents = ''
})

describe('useRadixBodyPointerEventsRecovery', () => {
  it('clears a stale body lock when the only open modal is no longer painted', () => {
    addOpenModal(false)
    document.body.style.pointerEvents = 'none'

    render(<Harness />)
    flushInterval()

    expect(document.body.style.pointerEvents).toBe('')
  })

  it('keeps the lock while a painted modal is open', () => {
    addOpenModal(true)
    document.body.style.pointerEvents = 'none'

    render(<Harness />)
    flushInterval()

    expect(document.body.style.pointerEvents).toBe('none')
  })

  it('clears the lock on window focus without waiting for the poll', () => {
    document.body.style.pointerEvents = 'none'
    render(<Harness />)

    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    expect(document.body.style.pointerEvents).toBe('')
  })
})
