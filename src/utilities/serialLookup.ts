import type { PayloadRequest } from 'payload'

const queues = new WeakMap<PayloadRequest, Promise<unknown>>()

/**
 * Runs `lookup` after any earlier one queued for the same request. Payload runs field validators in
 * parallel, and on MongoDB the first operations of a new transaction cannot run at the same time
 * ("Given transaction number ... does not match any in-progress transactions"), so database reads from
 * validators that share `req` go through here. Never call it from inside a queued lookup (it would wait
 * on itself).
 */
export function serialLookup<T>(req: PayloadRequest, lookup: () => Promise<T>): Promise<T> {
  const run = (queues.get(req) ?? Promise.resolve()).then(lookup, lookup)
  queues.set(
    req,
    run.catch(() => undefined),
  )
  return run
}
