// @vitest-environment jsdom
import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it } from 'vitest'

import { RefreshRouteOnSave } from '@/frontend/RefreshRouteOnSave'

import { nextSpies, resetNextMocks } from '../helpers/nextMocks'
import { act, renderClient } from '../helpers/client'

beforeEach(resetNextMocks)

describe('RefreshRouteOnSave', () => {
  it('refreshes once on mount and again on a same-origin document event', () => {
    renderClient(<RefreshRouteOnSave />)
    expect(nextSpies.router.refresh).toHaveBeenCalledTimes(1)

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'payload-document-event' }, origin: window.location.origin }),
      )
    })
    expect(nextSpies.router.refresh).toHaveBeenCalledTimes(2)

    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'payload-document-event' }, origin: 'https://evil.test' }))
    })
    expect(nextSpies.router.refresh).toHaveBeenCalledTimes(2)
  })
})
