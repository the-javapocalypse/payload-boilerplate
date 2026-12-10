/**
 * Client component testing with @testing-library/react. ONLY for specs that opt into jsdom with a
 * first-line `// @vitest-environment jsdom` docblock (the global environment stays node because
 * jsdom's realm breaks Payload's image resizing, so use this for pure UI components only).
 *
 *   // @vitest-environment jsdom
 *   import '../helpers/nextMocks'
 *   import { fireEvent, renderClient, screen } from '../helpers/client'
 *
 *   const { getByRole } = renderClient(<HeaderMenu>...</HeaderMenu>)
 *   fireEvent.click(getByRole('button'))
 *
 * Unmounts after each test automatically. Re-exports the RTL queries/utilities used most.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type React from 'react'
import { afterEach } from 'vitest'

afterEach(() => cleanup())

export function renderClient(ui: React.ReactElement) {
  return render(ui)
}

/** Dispatches a bubbling `pointerdown` (jsdom has no PointerEvent in every version). */
export function pointerDown(target: Element | Document): void {
  fireEvent(target, new Event('pointerdown', { bubbles: true }))
}

export { act, cleanup, fireEvent, screen, waitFor, within }
