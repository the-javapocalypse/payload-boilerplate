/**
 * Rendering helpers for the node environment (no DOM needed).
 *
 *   renderHtml(<Foo />)                     -> HTML string (react-dom/server renderToStaticMarkup)
 *   await renderServer(AsyncComp, props)    -> HTML string; async server components are awaited, also
 *                                              when nested inside the tree
 *   await renderPage(Page, {params, searchParams}) -> same, with Next's Promise-wrapped page props
 *   parseHtml(html)                         -> a jsdom Document for querySelector-style assertions
 *   textOf(html)                            -> visible text with tags removed and whitespace collapsed
 *
 * renderToStaticMarkup cannot run hooks with state/effects or event handlers; test those with
 * `renderClient` (tests/helpers/client.tsx) in a `// @vitest-environment jsdom` spec.
 * Sync components that call `usePathname` etc. work here once nextMocks is imported.
 */
import { JSDOM } from 'jsdom'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const isAsyncFn = (fn: unknown): fn is (props: unknown) => Promise<React.ReactNode> =>
  typeof fn === 'function' && fn.constructor?.name === 'AsyncFunction'

/** Recursively resolves async function components so the tree can be rendered synchronously. */
export async function resolveServerTree(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) {
    // Spread as varargs so React does not demand keys on the resolved children.
    return React.createElement(React.Fragment, null, ...(await Promise.all(node.map((child) => resolveServerTree(child)))))
  }
  if (!React.isValidElement(node)) return node
  const element = node as React.ReactElement<{ children?: React.ReactNode }>
  if (isAsyncFn(element.type)) {
    return resolveServerTree(await element.type(element.props))
  }
  if (element.props.children === undefined) return element
  const { children } = element.props
  const resolved = Array.isArray(children)
    ? await Promise.all(children.map((child) => resolveServerTree(child)))
    : [await resolveServerTree(children)]
  return React.cloneElement(element, undefined, ...resolved)
}

export function renderHtml(node: React.ReactNode): string {
  return renderToStaticMarkup(<>{node}</>)
}

/** Calls a (possibly async) server component, resolves nested async components, returns HTML. */
export async function renderServer<P extends object>(
  Component: (props: P) => React.ReactNode | Promise<React.ReactNode>,
  props: P = {} as P,
): Promise<string> {
  return renderHtml(await resolveServerTree(await Component(props)))
}

/** Renders a Next page/layout with Promise-wrapped `params` / `searchParams` (Next 15+ shape). */
export function renderPage<P extends { params?: unknown; searchParams?: unknown }>(
  Page: (props: P) => React.ReactNode | Promise<React.ReactNode>,
  args: { params?: Record<string, string | string[]>; searchParams?: Record<string, string | string[] | undefined> } = {},
): Promise<string> {
  return renderServer(Page, pageProps(args) as unknown as P)
}

/** `{ params: Promise.resolve(...), searchParams: Promise.resolve(...) }` for calling pages directly. */
export function pageProps(args: { params?: object; searchParams?: object } = {}) {
  return { params: Promise.resolve(args.params ?? {}), searchParams: Promise.resolve(args.searchParams ?? {}) }
}

/** Parses an HTML string into a jsdom Document (safe in the node environment: separate realm). */
export function parseHtml(html: string): Document {
  return new JSDOM(`<!doctype html><body>${html}`).window.document
}

/** Visible text: tags removed (adjacent tags count as a word break), entities decoded, whitespace collapsed. */
export function textOf(html: string): string {
  return (parseHtml(html.replace(/></g, '> <')).body.textContent ?? '').replace(/\s+/g, ' ').trim()
}
