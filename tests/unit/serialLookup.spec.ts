import type { PayloadRequest } from 'payload'
import { describe, expect, it } from 'vitest'

import { serialLookup } from '../../src/utilities/serialLookup'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('serialLookup', () => {
  it('runs lookups for one request one at a time, in call order', async () => {
    const req = {} as PayloadRequest
    const log: string[] = []
    let running = 0
    const lookup = (name: string, ms: number) => async () => {
      running++
      expect(running).toBe(1)
      log.push(`start ${name}`)
      await wait(ms)
      log.push(`end ${name}`)
      running--
      return name
    }
    const results = await Promise.all([serialLookup(req, lookup('a', 20)), serialLookup(req, lookup('b', 1)), serialLookup(req, lookup('c', 5))])
    expect(results).toEqual(['a', 'b', 'c'])
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c'])
  })

  it('keeps going after a failed lookup and passes the failure to its caller', async () => {
    const req = {} as PayloadRequest
    const failed = serialLookup(req, async () => {
      throw new Error('boom')
    })
    const next = serialLookup(req, async () => 'ok')
    await expect(failed).rejects.toThrow('boom')
    await expect(next).resolves.toBe('ok')
  })

  it('does not hold back lookups for other requests', async () => {
    const slow = serialLookup({} as PayloadRequest, () => wait(50).then(() => 'slow'))
    const order: string[] = []
    await Promise.all([slow.then((v) => order.push(v)), serialLookup({} as PayloadRequest, async () => 'fast').then((v) => order.push(v))])
    expect(order).toEqual(['fast', 'slow'])
  })
})
