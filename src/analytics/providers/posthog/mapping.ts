/**
 * Our events → PostHog batch items. Event names stay ours; properties are flattened into the names the
 * HogQL builders read (hogql.ts). PostHog-specific fields ($session_id, $ip, …) are only added here.
 */
import type { CollectedEvent } from '../../events'
import type { TermRef } from '../../types'
import type { CollectContext } from '../../types'
import type { PosthogBatchItem } from './http'

export const LIB_NAME = 'site-collect'

/** `|a|b|`: a delimited key HogQL can split and search without JSON typing issues. */
export function termKey(terms: TermRef[]): string {
  return terms.length ? `|${terms.map((t) => t.slug.replace(/\|/g, '')).join('|')}|` : ''
}

export function toPosthogItem(event: CollectedEvent, context: CollectContext): PosthogBatchItem {
  const properties: Record<string, unknown> = {
    $current_url: `${context.origin}${event.path}`,
    $lib: LIB_NAME,
    $pathname: event.path,
    // Anonymous events: no person profile is created or updated.
    $process_person_profile: false,
    $session_id: event.sessionId,
    device_type: event.deviceType,
    page_type: event.pageType,
    schema_v: event.v,
  }
  // GeoIP uses $ip; without a trustworthy client IP, disable it so the server's location is never used.
  if (context.ip) properties.$ip = context.ip
  else properties.$geoip_disable = true

  switch (event.name) {
    case 'page_viewed':
      properties.page_title = event.title
      properties.traffic_source = event.trafficSource ?? 'direct'
      if (event.referrerHost) {
        properties.$referring_domain = event.referrerHost
        properties.referrer_host = event.referrerHost
      }
      if (event.previousPath) properties.previous_path = event.previousPath
      for (const [key, value] of Object.entries(event.utm ?? {})) properties[`utm_${key}`] = value
      break
    case 'article_viewed': {
      const a = event.article
      Object.assign(properties, {
        article_author: a.author ?? null,
        article_categories: a.categories.map((c) => c.slug),
        article_categories_key: termKey(a.categories),
        article_id: a.id,
        article_published_at: a.publishedAt ?? null,
        article_reading_minutes: a.readingMinutes ?? null,
        article_slug: a.slug,
        article_tags: a.tags.map((t) => t.slug),
        article_tags_key: termKey(a.tags),
        article_title: a.title,
        view_id: event.viewId,
      })
      break
    }
    case 'article_engaged':
      Object.assign(properties, {
        article_id: event.articleId,
        engaged_seconds: event.seconds,
        max_scroll_depth: event.maxScrollDepth,
        total_engaged_seconds: event.totalSeconds,
        view_id: event.viewId,
      })
      break
    case 'article_scroll_depth':
      Object.assign(properties, { article_id: event.articleId, scroll_depth: event.depth, view_id: event.viewId })
      break
    case 'ad_impression':
    case 'ad_click':
    case 'ad_video_start':
    case 'ad_video_complete':
      Object.assign(properties, {
        ad_creative_id: event.creativeId,
        ad_media_type: event.mediaType,
        ad_placement_key: event.placementKey,
        ad_region: event.region,
        ad_slot_type: event.slotType,
      })
      break
  }
  return { distinct_id: event.sessionId, event: event.name, properties, timestamp: event.ts }
}
