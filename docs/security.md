# Security review (package 5a)

Scope: access control, custom endpoints and server actions, anti-spam, Custom HTML and embeds, admin views, preview, sessions, secrets, headers, dependencies. Production deployment (Docker, reverse proxy, TLS) is out of scope. Tests: `tests/int/security.int.spec.ts`.

## Fixed

| Severity | Issue | Fix |
| --- | --- | --- |
| High | Password-protected post bodies (`layout`, `content`) were returned to anonymous REST/GraphQL reads; only the page was gated | Field read access `hideFromAnonymousWhenPasswordProtected` (`src/access/index.ts`, `Posts.ts`). Frontend uses the Local API without access checks, so unlock still works |
| High | Any logged-in user (contributor) could update Site settings, Appearance, Menus, Presets, and upload/edit/delete Media | `SiteSettings.update = isAdmin`; Appearance, Menus, Presets writes = admin/editor (`payload.config.ts`); Media create = author+, update/delete = admin/editor |
| Medium | Post `password` readable by every logged-in user, including contributors | `postPasswordRead`: admin/editor or the post's own author |
| Medium | Comment moderation / blocklist keywords were public via `/api/globals/site-settings` | Field read = admin/editor |
| Medium | User `role` readable by anonymous visitors | Field read = logged in |
| Medium | `x-forwarded-for` trusted: anyone could spoof an IP and bypass the comment/form rate limit | See "Client IP" below |
| Medium | No throttle on post-password guesses | `unlockAttemptAllowed`: 10 per IP per post per 10 min (in memory, per process) |
| Medium | `/admin/themes` and the dashboard rendered the admin shell for anonymous visitors | `requireAdminUser` redirects to `/admin/login?redirect=...` |
| Medium | `PAYLOAD_SECRET` fell back to `''` | `requirePayloadSecret`: always fatal when missing (not during `next build`), and in production when shorter than 32 chars or a placeholder |
| Low | Payload accepted cookie auth from any `Origin` (`csrf` empty) | `csrf` = origin of `NEXT_PUBLIC_SERVER_URL` (+ 127.0.0.1 for localhost) + optional `CSRF_ORIGINS` |
| Low | Session cookie not `Secure` in production | `auth.cookies.secure` when `NODE_ENV=production`, `SameSite=Lax` |
| Low | No security headers | `src/proxy.ts` adds `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Content-Security-Policy: frame-ancestors 'self'`, `Permissions-Policy` to every response (public, admin, API, uploads). Same-origin live preview iframe keeps working. No script CSP: Payload admin needs inline scripts |
| Low | Preview secret in iframe and address-bar URLs | Removed, see "Preview" |

## Verified, no change needed

- Users: read is public for author archives, but `email` is logged-in only (anonymous reads and `where` probes on email return nothing); `sessions` is self-only; role/create are admin-only.
- Comments: public sees approved only; `authorEmail`, `ipHash`, `userAgent`, `user` are logged-in only. The public loader (`src/frontend/data/comments.ts`) `select`s public fields only. Public submissions run through `submitComment` (honeypot, signed time token, rate limit, keyword moderation, link count).
- Form submissions: create/update denied through the API, read admin/editor, `ipHash` never readable. Forms: admin/editor only.
- Populated relationships honour field access: `post.author` at depth 2 has no email for anonymous.
- Every `overrideAccess: true` use was reviewed. None passes data to a public renderer except `loadComments` (select-limited) and the post page (server component; the locked state renders no body).
- Redirect map (`/next/redirects`) is public by design and only exposes URL redirects of public content.
- Preview route: `getSafeRedirect` blocks absolute and protocol-relative targets; requires a valid login.
- Server actions: Next's built-in Origin vs Host check applies; `next.config.ts` sets no `serverActions.allowedOrigins`, so it is same-origin only. Unlock cookie is HMAC with the password included, httpOnly, path-scoped, `secure` in production, compared in constant time. Quick Draft runs with `overrideAccess: false` as the signed-in user. Theme endpoints are admin-only and use `overrideAccess: false` where a collection write matters.
- Form redirect after submit (`safeRedirect`): only same-site paths or http(s) URLs, set by admin/editor in the form.
- Custom HTML: `code` has `create`/`update` access = admin. Tested for posts, synced patterns and presets: an editor's HTML is dropped everywhere the blocks are reused (the presets plugin copies the block definition with its field access).
- Embeds (`src/utilities/embed.ts`): provider HTML is never injected; only one iframe `src`, https, allowlisted host and path prefix survive, everything else is a link card. Unrelated hosts become plain `http(s)` links without credentials.
- Uploads: Payload serves uploaded files with a restrictive `Content-Security-Policy` and our `nosniff`.

## Client IP and rate limiting

Next fills `x-forwarded-for` from the socket only when the header is missing, so a client can send any value. `clientIp()` therefore ignores proxy headers by default and returns `null`; all such requests share one bucket with a 10x higher cap (`SHARED_BUCKET_MAX = 50` per 10 minutes) so a flood is bounded without one spammer locking everyone out immediately. Next does not expose the socket address to server actions (there is no `request.ip` in this version).

Behind a reverse proxy that appends to `x-forwarded-for`, set `TRUST_PROXY_HEADERS=true`. The entry added by your proxy (rightmost) is used; set `TRUST_PROXY_HOPS=2` when two proxies (for example CDN plus load balancer) append. Entries to the left are client-controlled and never used. Only enable this when the app is not reachable directly. Not in `.env.example` on purpose.

The comment and form tokens (minimum 3 seconds, honeypot) still apply either way.

## Analytics and privacy

Details and rationale: [docs/analytics.md](analytics.md#privacy-and-consent).

- First-party endpoint `POST /next/events`: Origin must be the site (or `CSRF_ORIGINS`), otherwise 403; body capped at 32 KB and 25 events; strict schema validation (unknown fields and events are dropped, strings capped, ids and slugs restricted to safe characters); in-memory rate limit per client IP (60/min, shared bucket 600/min when the IP is unknown). It writes nothing to the database.
- Not tracked: signed-in users (tracker not rendered; requests carrying the Payload cookie are dropped), draft/preview mode, `DNT: 1`, `Sec-GPC: 1`, bots and headless browsers.
- No cookies, no localStorage, no user ids, no fingerprinting. Default session id is random per tab in `sessionStorage`. Referrers are reduced to their host on the server; query strings are never stored.
- IP addresses are forwarded to PostHog (`$ip`) only when the client IP is trusted (`TRUST_PROXY_HEADERS`), for GeoIP; otherwise GeoIP is disabled per event. Turn on "Discard client IP data" in PostHog so only the derived country/city is kept. We never store IPs.
- `POSTHOG_PERSONAL_API_KEY` is server-only; HogQL values are validated and escaped (no user input reaches a query unvalidated); the browser never talks to PostHog.
- The admin view and dashboard card are administrator/editor only (`canViewAnalytics`); the data service enforces the same check.

## Preview

`/next/preview` always required a valid login (`payload.auth`), then enables draft mode, so the secret was a second factor that only protected against a cross-site link flipping draft mode on in the victim's own browser (no data is exposed to the attacker). That is not worth putting a secret in URLs, browser history, referrers and iframes, so preview URLs now carry only `path` (and `theme`). A `previewSecret` parameter from old links is ignored. `PREVIEW_SECRET` is no longer read; the variable can be removed.

## Sessions (concurrent logins)

Payload (`useSessions: true`, the default) stores sessions on the user row and adds one with read-modify-write (`node_modules/payload/dist/auth/sessions.js`). Two logins of the same user within a few milliseconds can overwrite each other's session. The losing token is treated as anonymous until that person logs in again. Real impact is small: it needs two logins of the same account at the same instant, and the cost is one re-login. It hit the e2e suite only because workers logged in in parallel (now a single shared session).

`auth.useSessions: false` removes the race but makes tokens stateless: logout and password reset would no longer revoke a token before its expiry (2 hours by default). That is worse than the rare re-login, so sessions stay on. Keep logins serial in automation.

## Known gaps, deferred

- Any logged-in user can read other authors' drafts (WordPress limits contributors to their own). Low risk for a trusted-team blog.
- `payload-folders` (media folders) can be changed by any logged-in user.
- `users` is publicly listable (id, displayName, slug, bio, avatar) by design for author archives.
- The unlock throttle is per process. With several instances, put rate limiting at the proxy too.
- HSTS and a script CSP belong to the deployment (proxy/CDN); not set here.
- Comments created by logged-in users through the API skip the public form's anti-spam checks, by design (they are authenticated).

## Dependency audit (`npm audit --omit=dev`)

9 findings (4 high, 5 moderate), none fixable without a major or out-of-range upgrade:

- `sharp < 0.35.5` (high, librsvg CVE): relevant if untrusted SVGs are processed on upload. Uploads need an author or above. Upgrade sharp to 0.35.6 when Payload permits it.
- `happy-dom <= 21.0.3` via `@lexical/headless` via `@payloadcms/richtext-lexical` (high): used for server-side Lexical HTML conversion; this app does not feed it untrusted HTML. Fix arrives with a Payload update.
