import { describe, expect, it } from 'vitest'

import { createsCycle, termNames } from '@/utilities/taxonomy'

// parent map: 1 <- 2 <- 3 (3's parent is 2, 2's parent is 1)
const parents: Record<string, number | null> = { '1': null, '2': 1, '3': 2, '9': 10, '10': 9 }
const getParentOf = async (id: number | string) => parents[String(id)] ?? null

describe('createsCycle', () => {
  it('allows no parent and unrelated parents', async () => {
    expect(await createsCycle(3, null, getParentOf)).toBe(false)
    expect(await createsCycle(undefined, 2, getParentOf)).toBe(false)
    expect(await createsCycle(1, undefined, getParentOf)).toBe(false)
  })
  it('allows re-parenting to an ancestor or sibling branch', async () => {
    expect(await createsCycle(3, 1, getParentOf)).toBe(false)
  })
  it('rejects a category as its own parent', async () => {
    expect(await createsCycle(2, 2, getParentOf)).toBe(true)
    expect(await createsCycle(2, '2', getParentOf)).toBe(true)
  })
  it('rejects a parent that is a descendant', async () => {
    expect(await createsCycle(1, 3, getParentOf)).toBe(true)
    expect(await createsCycle(1, 2, getParentOf)).toBe(true)
  })
  it('stops on a pre-existing loop', async () => {
    expect(await createsCycle(5, 9, getParentOf)).toBe(true)
  })
})

describe('termNames', () => {
  it('joins populated names and skips ids', () => {
    expect(termNames([{ name: 'A' }, 3, { name: 'B' }])).toBe('A, B')
    expect(termNames([3])).toBeNull()
    expect(termNames(undefined)).toBeNull()
  })
})
