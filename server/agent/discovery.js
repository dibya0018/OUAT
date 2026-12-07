/**
 * Files that tell agents and crawlers what the site is: /llms.txt, /sitemap.xml and the MCP
 * Server Card. All public and read-only, so any origin may fetch them.
 */
import { Router } from 'express'
import { BRAND } from '../../src/lib/brand.js'
import { PAGE_META } from '../../src/lib/pageMeta.js'
import { COLLECTION_PATHS, getCollectionPath } from '../../src/lib/collections.js'
import { POLICIES } from '../../src/pages/policies/policyContent.js'
import { siteUrl } from '../lib/appEnv.js'
import { formatInr, getCollections, getProducts, orFallback, productOffer } from './catalogData.js'
import { CAPABILITIES, SERVER_INFO, SUPPORTED_VERSIONS, TOOL_LIST } from './mcp.js'
import { markdownPath } from './render.js'

const router = Router()
const ANY_ORIGIN = { 'Access-Control-Allow-Origin': '*' }
const oneLine = (s, max = 160) => {
  const text = String(s ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/* ---------- llms.txt (https://llmstxt.org) ---------- */

export async function buildLlmsTxt(base) {
  const [collections, products] = await Promise.all([orFallback(getCollections(), []), orFallback(getProducts(), [])])
  const md = (path) => `${base}${markdownPath(path)}`
  const item = (label, url, note) => `- [${label.replace(/([[\]])/g, '\\$1')}](${url})${note ? `: ${oneLine(note)}` : ''}`

  return [
    `# ${BRAND.name} ${BRAND.longName}`,
    '',
    `> Online store of a women-led studio in ${BRAND.location}, that turns discarded glass bottles into glassware, soy candles, kitchenware and jewellery. Prices are in Indian rupees (INR); orders ship within India.`,
    '',
    'Every page has a Markdown version: add `.md` to its URL (the homepage is `/index.md`), or request the page with `Accept: text/markdown`.',
    '',
    `Contact: ${BRAND.email} · ${BRAND.phone} · Instagram @${BRAND.instagramHandle}`,
    '',
    '## Shop',
    '',
    item('All products', md('/shop'), PAGE_META.shop.description),
    ...collections.map((c) => item(c.name, md(getCollectionPath(c.slug)), c.tagline || c.description)),
    '',
    ...(products.length
      ? [
          '## Products',
          '',
          ...products.map((p) => {
            const { price, inStock } = productOffer(p)
            return item(p.name, md(`/product/${p.slug}`), `${formatInr(price)}${inStock ? '' : ' (sold out)'}. ${p.shortStory ?? ''}`)
          }),
          '',
        ]
      : []),
    '## About',
    '',
    item('Our story', md('/about'), PAGE_META.story.description),
    item('Our impact', md('/impact'), PAGE_META.impact.description),
    item('Gifting & B2B', md('/gifting-b2b'), PAGE_META.b2b.description),
    item('Contact', md('/contact'), PAGE_META.contact.description),
    '',
    '## Policies',
    '',
    ...Object.entries(POLICIES).map(([slug, p]) => item(p.title, md(`/policies/${slug}`), p.description)),
    '',
    '## For agents',
    '',
    item('MCP server', `${base}/mcp`, 'Read-only MCP server (Streamable HTTP): search products, product details, collections and store policies'),
    item('MCP server card', `${base}/.well-known/mcp/server-card.json`),
    item('Products API', `${base}/api/products`, 'JSON list of products'),
    '',
    '## Optional',
    '',
    item('Sitemap', `${base}/sitemap.xml`),
    '',
  ].join('\n')
}

router.get('/llms.txt', async (_req, res, next) => {
  try {
    const body = await buildLlmsTxt(siteUrl())
    res.set({ ...ANY_ORIGIN, 'Cache-Control': 'public, max-age=3600' })
    res.type('text/plain; charset=utf-8').send(body)
  } catch (err) {
    next(err)
  }
})

/* ---------- sitemap.xml ---------- */

const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c])

router.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const base = siteUrl()
    const products = await orFallback(getProducts(), [])
    const urls = [
      ['/', 'weekly', '1.0'],
      ['/shop', 'weekly', '0.9'],
      ...Object.values(COLLECTION_PATHS).map((p) => [p, 'weekly', '0.8']),
      ['/about', 'monthly', '0.7'],
      ['/impact', 'monthly', '0.7'],
      ['/gifting-b2b', 'monthly', '0.8'],
      ['/contact', 'yearly', '0.5'],
      ...products.map((p) => [`/product/${p.slug}`, 'monthly', '0.7']),
      ...Object.keys(POLICIES).map((slug) => [`/policies/${slug}`, 'yearly', '0.3']),
    ]
    const body = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        ([path, freq, priority]) =>
          `  <url><loc>${xml(base + path)}</loc><changefreq>${freq}</changefreq><priority>${priority}</priority></url>`,
      ),
      '</urlset>',
      '',
    ].join('\n')
    res.set('Cache-Control', 'public, max-age=3600')
    res.type('application/xml; charset=utf-8').send(body)
  } catch (err) {
    next(err)
  }
})

/* ---------- MCP Server Card ---------- */

/**
 * Server Card per the MCP server-card schema (SEP-2127; remotes[] holds the endpoint).
 * serverInfo / transport / capabilities repeat the same facts in the shape of the earlier
 * SEP-1649 draft, which some scanners still read; the schema allows extra keys.
 */
export function serverCard(base) {
  const endpoint = `${base}/mcp`
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: SERVER_INFO.name,
    version: SERVER_INFO.version,
    title: SERVER_INFO.title,
    description: 'Search O.U.A.T. upcycled-glass products, prices, stock and store policies (read-only).',
    websiteUrl: `${base}/`,
    icons: [{ src: `${base}/favicon.svg`, mimeType: 'image/svg+xml', sizes: ['any'] }],
    remotes: [{ type: 'streamable-http', url: endpoint, supportedProtocolVersions: SUPPORTED_VERSIONS }],
    serverInfo: SERVER_INFO,
    transport: { type: 'streamable-http', endpoint },
    capabilities: CAPABILITIES,
    authentication: { required: false },
    tools: TOOL_LIST.map(({ name, title, description }) => ({ name, title, description })),
  }
}

const CARD_PATHS = ['/.well-known/mcp/server-card.json', '/.well-known/mcp.json', '/mcp/server-card']
const CARD_CORS = {
  ...ANY_ORIGIN,
  'Access-Control-Allow-Methods': 'GET',
  'Access-Control-Allow-Headers': 'Content-Type, If-None-Match',
  'Access-Control-Expose-Headers': 'ETag',
}

router.options(CARD_PATHS, (_req, res) => res.set(CARD_CORS).sendStatus(204))

router.get(CARD_PATHS, (req, res) => {
  const cardType = 'application/mcp-server-card+json'
  res.set({ ...CARD_CORS, 'Cache-Control': 'public, max-age=3600' })
  res.vary('Accept')
  res.type(req.accepts([cardType]) && (req.get('accept') ?? '').includes(cardType) ? cardType : 'application/json')
  res.send(JSON.stringify(serverCard(siteUrl()), null, 2))
})

export default router
