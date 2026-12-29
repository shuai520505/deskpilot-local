// A custom provider can be slow to honor AbortSignal. Stop accepting results
// immediately and detach listeners even when it never settles.
export async function interruptible(signal, operation) {
  signal.throwIfAborted()
  const cancelled = Promise.withResolvers()
  const abort = () => cancelled.reject(signal.reason)
  signal.addEventListener('abort', abort, { once: true })
  try {
    const work = Promise.resolve().then(() => {
      signal.throwIfAborted()
      return operation()
    })
    return await Promise.race([cancelled.promise, work])
  } finally {
    signal.removeEventListener('abort', abort)
  }
}
