/** A per-request deadline with support for Safari versions without AbortSignal.any/timeout. */
export function requestDeadline(timeoutMs: number, caller?: AbortSignal) {
  const request = new AbortController()
  let timedOut = false
  const forward = () => request.abort()
  if (caller?.aborted) forward()
  else caller?.addEventListener('abort', forward, { once: true })
  const timer = setTimeout(() => {
    if (request.signal.aborted) return
    timedOut = true
    request.abort()
  }, timeoutMs)

  return {
    signal: request.signal,
    timedOut: () => timedOut,
    dispose: () => {
      clearTimeout(timer)
      caller?.removeEventListener('abort', forward)
    },
  }
}
