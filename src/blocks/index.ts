import type { Block } from 'payload'

import { Callout } from './Callout'
import { CallToAction } from './CallToAction'
import { CoverBanner } from './CoverBanner'
import { Embed } from './Embed'
import { FormBlock } from './FormBlock'
import { Gallery } from './Gallery'
import { Html } from './Html'
import { ImageBlock } from './Image'
import { Intro } from './Intro'
import { PullQuote } from './PullQuote'
import { ReusableBlock } from './ReusableBlock'
import { Text } from './Text'
import { TwoColumns } from './TwoColumns'

/** Blocks a synced pattern may contain: everything except itself, so patterns can never nest. */
export const patternBlocks: Block[] = [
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
  Embed,
  Html,
]

export const postBlocks: Block[] = [...patternBlocks, ReusableBlock]
