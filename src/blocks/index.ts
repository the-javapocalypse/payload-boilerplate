import type { Block } from 'payload'

import { AdSlot } from './AdSlot'
import { Callout } from './Callout'
import { CallToAction } from './CallToAction'
import { CoverBanner } from './CoverBanner'
import { Embed } from './Embed'
import { FeatureCircles } from './FeatureCircles'
import { FormBlock } from './FormBlock'
import { Gallery } from './Gallery'
import { Hero } from './Hero'
import { Html } from './Html'
import { ImageBlock } from './Image'
import { Intro } from './Intro'
import { LatestPosts } from './LatestPosts'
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

export const postBlocks: Block[] = [...patternBlocks, AdSlot, ReusableBlock]

/** Page bodies also get the landing-page sections (hero, feature circles, latest posts). */
export const pageBlocks: Block[] = [Hero, FeatureCircles, LatestPosts, ...postBlocks]
