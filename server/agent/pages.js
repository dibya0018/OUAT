/**
 * Serves storefront pages (everything that isn't /api, /uploads or a static file):
 *   - real status codes: 404 for unknown URLs and products, 301 for old or duplicate URLs
 *   - the page's head tags and content in the HTML itself, for agents that don't run JavaScript
 *   - Markdown instead of HTML when asked (Accept: text/markdown, or /page.md, /index.md)
 *   - a Link header pointing at the Markdown version and llms.txt
 */
import { siteUrl } from '../lib/appEnv.js'
import { BRAND } from '../../src/lib/brand.js'
import { fullTitle, resolvePage } from './pageModel.js'
import { markdownPath, renderHtml, renderMarkdown } from './render.js'

/** True when the Accept header prefers Markdown to HTML (q-values respected). */
export function prefersMarkdown(accept) {
  const q = {}
  for (const part of String(accept ?? '').toLowerCase().split(',')) {
    const [type, ...params] = part.split(';').map((s) => s.trim())
    if (!type) continue
    const qParam = params.find((p) => p.startsWith('q='))
    const value = qParam ? Number(qParam.slice(2)) : 1
    q[type] = Number.isFinite(value) ? value : 0
  }
  const markdown = q['text/markdown'] ?? q['text/x-markdown'] ?? 0
  const html = q['text/html'] ?? q['application/xhtml+xml'] ?? 0
  return markdown > 0 && markdown >= html
}

const HAS_FILE_EXTENSION = /\.[a-z0-9]{1,8}$/i

/** @param {{ getShell: (url: string) => Promise<string> }} options  getShell returns index.html (built or dev-transformed). */
export function createPageHandler({ getShell }) {
  return async function pageHandler(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    if (/^\/(api|uploads)(\/|$)/.test(req.path)) return next()

    const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : ''
    let path
    try {
      path = decodeURIComponent(req.path)
    } catch {
      return res.status(400).type('text/plain').send('Bad request')
    }

    // One URL per page: /shop/ → /shop
    if (path.length > 1 && path.endsWith('/')) {
      return res.redirect(301, encodeURI(path.replace(/\/+$/, '') || '/') + query)
    }

    let markdown = false
    if (/\.md$/i.test(path)) {
      markdown = true
      path = path.slice(0, -3)
      if (path === '/index' || path === '') path = '/'
    } else if (HAS_FILE_EXTENSION.test(path)) {
      // A file that the static middleware didn't find: say so plainly instead of sending the app.
      return res.status(404).type('text/plain').send('Not found')
    }

    const base = siteUrl()
    let resolved
    try {
      resolved = await resolvePage(path, base)
    } catch (err) {
      // Catalogue unreachable: serve the app (it has its own fallbacks) rather than a false 404.
      console.error('[pages] could not resolve', path, err.message)
      resolved = {
        status: 200,
        page: { path, title: fullTitle(), description: BRAND.summary, noIndex: true, h1: `${BRAND.name} ${BRAND.longName}`, intro: [BRAND.summary], sections: [] },
      }
    }

    if (resolved.redirect) {
      return res.redirect(301, encodeURI(markdown ? markdownPath(resolved.redirect) : resolved.redirect) + query)
    }

    res.vary('Accept')
    res.set('Cache-Control', 'public, max-age=0, must-revalidate')
    if (!markdown && !resolved.appOnly) markdown = prefersMarkdown(req.get('accept'))

    if (markdown) {
      if (resolved.appOnly) return res.status(404).type('text/plain').send('Not found')
      const { page } = resolved
      res.status(resolved.status)
      res.set('Link', `<${base}${encodeURI(page.path)}>; rel="canonical"`)
      if (page.noIndex) res.set('X-Robots-Tag', 'noindex')
      return res.type('text/markdown; charset=utf-8').send(renderMarkdown(page, base))
    }

    let shell
    try {
      shell = await getShell(req.originalUrl)
    } catch (err) {
      return next(err)
    }
    if (!resolved.appOnly) {
      res.set(
        'Link',
        [
          `<${encodeURI(markdownPath(resolved.page.path))}>; rel="alternate"; type="text/markdown"`,
          '</llms.txt>; rel="describedby"; type="text/plain"',
        ].join(', '),
      )
    }
    res.status(resolved.status).type('html').send(renderHtml(shell, resolved, base))
  }
}
