import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestDeadline } from './deadline'

afterEach(() => vi.useRealTimers())

describe('requestDeadline', () => {
  it('distinguishes an expired request from a caller cancellation', () => {
    vi.useFakeTimers()
    const caller = new AbortController()
    const canceled = requestDeadline(100, caller.signal)
    const expired = requestDeadline(100)
    caller.abort()
    vi.advanceTimersByTime(100)
    expect(canceled.signal.aborted).toBe(true)
    expect(canceled.timedOut()).toBe(false)
    expect(expired.signal.aborted).toBe(true)
    expect(expired.timedOut()).toBe(true)
    canceled.dispose()
    expired.dispose()
  })

  it('cleans up both the timeout and caller listener after the request finishes', () => {
    vi.useFakeTimers()
    const caller = new AbortController()
    const completed = requestDeadline(10, caller.signal)
    completed.dispose()
    caller.abort()
    vi.advanceTimersByTime(100)
    expect(completed.signal.aborted).toBe(false)
  })
})
