import React from 'react'

import { getActiveTheme } from '@/themes/resolve'

export default async function NotFound() {
  const theme = await getActiveTheme()
  const { notFound: NotFoundTemplate } = theme.templates
  return <NotFoundTemplate />
}
