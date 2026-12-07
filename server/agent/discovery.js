/**
 * Files that tell agents and crawlers what the site is: /llms.txt, /sitemap.xml and the MCP
 * Server Card. All public and read-only, so any origin may fetch them.
 */
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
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

/**
 * When this build of the site was made (dist/index.html): the last time pages whose words live in
 * the code (story, impact…) can have changed. Without a build (dev server), when the server started.
 */
const BUILT_AT = (() => {
  try {
    return fs.statSync(fileURLToPath(new URL('../../dist/index.html', import.meta.url))).mtime
  } catch {
    return new Date()
  }
})()

const toDate = (value) => {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date : null
}
/** The latest of `dates`, ignoring missing ones; `fallback` if there are none. */
const latest = (dates, fallback = null) => dates.filter(Boolean).reduce((a, b) => (b > a ? b : a), null) ?? fallback

/** When a product last changed: products.updated_at, or before that column exists, the day it was added. */
const productChanged = (p) => toDate(p.updatedAt ?? p.createdAt)

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
/** A policy's "updated" text ("October 2026") as the first of that month, or null. */
function policyUpdated(text) {
  const match = /^([a-z]+)\s+(\d{4})$/i.exec(String(text ?? '').trim())
  const month = match ? MONTHS.indexOf(match[1].toLowerCase()) : -1
  return month === -1 ? null : new Date(Date.UTC(Number(match[2]), month, 1))
}

/** Every public page with when it last changed ([path, lastmod, changefreq, priority]). */
export async function sitemapEntries() {
  const [products, collections] = await Promise.all([orFallback(getProducts(), []), orFallback(getCollections(), [])])
  const collectionChanged = (slug) =>
    latest(
      [toDate(collections.find((c) => c.slug === slug)?.updatedAt), ...products.filter((p) => p.collection === slug).map(productChanged)],
      BUILT_AT,
    )
  const catalogueChanged = latest([...collections.map((c) => toDate(c.updatedAt)), ...products.map(productChanged)], BUILT_AT)

  return [
    // The homepage also carries copy from the code, so a new build counts too.
    ['/', latest([catalogueChanged, BUILT_AT]), 'weekly', '1.0'],
    ['/shop', catalogueChanged, 'weekly', '0.9'],
    ...Object.entries(COLLECTION_PATHS).map(([slug, path]) => [path, collectionChanged(slug), 'weekly', '0.8']),
    ['/about', BUILT_AT, 'monthly', '0.7'],
    ['/impact', BUILT_AT, 'monthly', '0.7'],
    ['/gifting-b2b', BUILT_AT, 'monthly', '0.8'],
    ['/contact', BUILT_AT, 'yearly', '0.5'],
    ...products.map((p) => [`/product/${p.slug}`, productChanged(p) ?? BUILT_AT, 'monthly', '0.7']),
    ...Object.entries(POLICIES).map(([slug, p]) => [`/policies/${slug}`, policyUpdated(p.updated) ?? BUILT_AT, 'yearly', '0.3']),
  ]
}

router.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const base = siteUrl()
    const entries = await sitemapEntries()
    const body = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...entries.map(
        ([path, lastmod, freq, priority]) =>
          `  <url><loc>${xml(base + path)}</loc><lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod><changefreq>${freq}</changefreq><priority>${priority}</priority></url>`,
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
