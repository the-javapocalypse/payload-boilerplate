import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { FeedParseError, parseFeedText, textToHtml } from '@/feeds/parse'

const fixture = (name: string) => readFileSync(path.join(__dirname, '../fixtures/feeds', name), 'utf8')

describe('parseFeedText', () => {
  it('parses RSS 2.0 with content:encoded, enclosure, dc:creator and guid isPermaLink=false', () => {
    const feed = parseFeedText(fixture('rss2.xml'))
    expect(feed.format).toBe('rss')
    expect(feed.title).toBe('Example Blog')
    expect(feed.items).toHaveLength(3)
    const [third] = feed.items
    expect(third.guid).toBe('example-guid-3')
    expect(third.link).toBe('https://example.test/posts/third')
    expect(third.author).toBe('Jane Writer')
    expect(third.summaryHtml).toBe('Summary of the third post.')
    expect(third.contentHtml).toContain('<strong>third</strong>')
    expect(third.publishedAt?.toISOString()).toBe('2024-01-03T10:00:00.000Z')
    expect(third.imageCandidates).toEqual(['https://example.test/img/enclosure.png'])
  })

  it('parses Atom entries (html content, summary, author, updated as date fallback, no content)', () => {
    const feed = parseFeedText(fixture('atom.xml'))
    expect(feed.format).toBe('atom')
    const [two, one] = feed.items
    expect(two.guid).toBe('urn:uuid:entry-2')
    expect(two.link).toBe('https://atom.example.test/entries/two')
    expect(two.author).toBe('Atom Author')
    expect(two.contentHtml).toBe('<p>Body of entry <em>two</em>.</p>')
    expect(two.publishedAt?.toISOString()).toBe('2024-02-02T12:00:00.000Z')
    expect(one.contentHtml).toBe('')
    expect(one.summaryHtml).toBe('Summary of entry one.')
    expect(one.publishedAt?.toISOString()).toBe('2024-02-01T12:00:00.000Z')
  })

  it('orders Media RSS candidates: media:content before media:thumbnail', () => {
    const feed = parseFeedText(fixture('media-rss.xml'))
    expect(feed.items[0].imageCandidates).toEqual([
      'https://media.example.test/media-content.png',
      'https://media.example.test/thumb.png',
    ])
    expect(feed.items[1].imageCandidates).toEqual(['https://media.example.test/thumb-b.png'])
  })

  it('keeps items without a guid (guid null, link kept) and without any identifier', () => {
    const feed = parseFeedText(fixture('no-guid.xml'))
    expect(feed.items[0].guid).toBeNull()
    expect(feed.items[0].link).toBe('https://noguid.example.test/one')
    expect(feed.items[1].link).toBeNull()
    expect(feed.items[1].publishedAt).toBeNull()
  })

  it('parses RDF and JSON Feed, and escapes plain-text Atom content', () => {
    const rdf = parseFeedText(
      `<?xml version="1.0"?><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel rdf:about="http://x.test/"><title>X</title><link>http://x.test/</link><description>d</description></channel><item rdf:about="http://x.test/1"><title>One</title><link>http://x.test/1</link><description>desc</description><dc:date>2024-01-01T00:00:00Z</dc:date><dc:creator>Bob</dc:creator></item></rdf:RDF>`,
    )
    expect(rdf.format).toBe('rdf')
    expect(rdf.items[0]).toMatchObject({ author: 'Bob', link: 'http://x.test/1', title: 'One' })
    expect(rdf.items[0].publishedAt?.toISOString()).toBe('2024-01-01T00:00:00.000Z')

    const json = parseFeedText(
      JSON.stringify({
        items: [{ content_text: 'a < b', date_published: '2024-01-01T00:00:00Z', id: '1', image: 'http://j.test/i.png', url: 'http://j.test/1' }],
        title: 'J',
        version: 'https://jsonfeed.org/version/1.1',
      }),
    )
    expect(json.format).toBe('json')
    expect(json.items[0].contentHtml).toBe('<p>a &lt; b</p>')
    expect(json.items[0].imageCandidates).toEqual(['http://j.test/i.png'])
    expect(json.items[0].title).toBe('a < b')

    const atom = parseFeedText(
      `<feed xmlns="http://www.w3.org/2005/Atom"><title>t</title><id>x</id><updated>2024-01-01T00:00:00Z</updated><entry><id>1</id><updated>2024-01-01T00:00:00Z</updated><link rel="enclosure" type="image/jpeg" href="http://a.test/i.jpg"/><content type="text">a &amp; b</content></entry></feed>`,
    )
    expect(atom.items[0].contentHtml).toBe('<p>a &amp; b</p>')
    expect(atom.items[0].imageCandidates).toEqual(['http://a.test/i.jpg'])
  })

  it('throws FeedParseError for broken, empty and non-feed input', () => {
    expect(() => parseFeedText(fixture('broken.xml'))).toThrow(FeedParseError)
    expect(() => parseFeedText('   ')).toThrow(FeedParseError)
    expect(() => parseFeedText('<html><body>hi</body></html>')).toThrow(FeedParseError)
  })

  it('textToHtml escapes and splits paragraphs', () => {
    expect(textToHtml('a <b>\nc\n\nd')).toBe('<p>a &lt;b&gt;<br>c</p><p>d</p>')
  })
})
