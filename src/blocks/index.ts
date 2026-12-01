import type { Block } from 'payload'

import { Callout } from './Callout'
import { CallToAction } from './CallToAction'
import { CoverBanner } from './CoverBanner'
import { FormBlock } from './FormBlock'
import { Gallery } from './Gallery'
import { ImageBlock } from './Image'
import { Intro } from './Intro'
import { PullQuote } from './PullQuote'
import { Text } from './Text'
import { TwoColumns } from './TwoColumns'

export const postBlocks: Block[] = [
  Text,
  ImageBlock,
  PullQuote,
  Callout,
  TwoColumns,
  Gallery,
  Intro,
  CoverBanner,
  CallToAction,
  FormBlock,
]
