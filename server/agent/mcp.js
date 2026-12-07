/**
 * A small, public, read-only MCP server at POST /mcp (Streamable HTTP, stateless, JSON responses).
 * Lets AI agents browse the catalogue and store policies; ordering still happens on the website.
 *
 * Speaks MCP 2026-07-28 (every request carries its protocol version, server/discover) and the
 * older initialize handshake (2025-11-25 and before). No dependencies: the protocol needed for
 * a handful of read-only tools is small.
 */
import express, { Router } from 'express'
import { BRAND } from '../../src/lib/brand.js'
import { getCollectionPath } from '../../src/lib/collections.js'
import { CATALOGUE_TOOLS } from '../../src/lib/storeTools.js'
import { POLICIES } from '../../src/pages/policies/policyContent.js'
import { siteUrl } from '../lib/appEnv.js'
import { clientIp, createRateLimiter } from '../lib/rateLimit.js'
import { getCollections, getProduct, getProducts, productDetails, productSummary } from './catalogData.js'

export const SERVER_INFO = { name: 'com.ouatworld/store', title: 'O.U.A.T. store', version: '1.0.0' }
export const CURRENT_VERSION = '2026-07-28'
/** Newest first. initialize (pre-2026) clients get the newest legacy version unless they ask for another. */
export const SUPPORTED_VERSIONS = [CURRENT_VERSION, '2025-11-25', '2025-06-18', '2025-03-26']
const LEGACY_VERSIONS = SUPPORTED_VERSIONS.slice(1)
export const CAPABILITIES = { tools: { listChanged: false } }

const INSTRUCTIONS = [
  `Read-only access to the catalogue of ${BRAND.name} ${BRAND.longName}, a women-led studio in Goa, India,`,
  'that makes glassware, soy candles, kitchenware and jewellery from reclaimed glass bottles.',
  'Prices are in Indian rupees (INR); orders ship within India.',
  'This server cannot place orders: to buy, send the customer to the product URL.',
  `Questions: ${BRAND.email} or ${BRAND.phone}.`,
].join(' ')

class ToolError extends Error {}

const TOOLS = [
  {
    ...CATALOGUE_TOOLS.list_collections,
    async run(base) {
      const [collections, products] = await Promise.all([getCollections(), getProducts()])
      return {
        collections: collections.map((c) => ({
          slug: c.slug,
          name: c.name,
          tagline: c.tagline ?? '',
          description: c.description ?? '',
          url: `${base}${getCollectionPath(c.slug)}`,
          productCount: products.filter((p) => p.collection === c.slug).length,
        })),
      }
    },
  },
  {
    ...CATALOGUE_TOOLS.search_products,
    async run(base, args) {
      const words = String(args.query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
      const limit = Math.min(Math.max(Math.trunc(Number(args.limit) || 20), 1), 50)
      const maxPrice = args.max_price == null ? null : Number(args.max_price)
      const matches = (await getProducts())
        .filter((p) => !args.collection || p.collection === args.collection)
        .filter((p) => {
          if (!words.length) return true
          const haystack = [p.name, p.shortStory, p.description, p.collection, p.origin, p.colour, p.details?.material]
            .join(' ')
            .toLowerCase()
          return words.every((w) => haystack.includes(w))
        })
        .map((p) => productSummary(base, p))
        .filter((p) => maxPrice == null || p.price <= maxPrice)
        .filter((p) => !args.in_stock_only || p.inStock)
      return { total: matches.length, products: matches.slice(0, limit) }
    },
  },
  {
    ...CATALOGUE_TOOLS.get_product,
    async run(base, args) {
      const slug = String(args.slug ?? '').trim().replace(/^.*\/product\//, '').replace(/[/?#].*$/, '')
      if (!slug) throw new ToolError('Give the product slug, e.g. "valley-of-flowers".')
      const product = await getProduct(slug)
      if (!product) throw new ToolError(`No product with slug "${slug}". Use search_products to find one.`)
      return productDetails(base, product)
    },
  },
  {
    ...CATALOGUE_TOOLS.get_policy,
    async run(base, args) {
      const policy = POLICIES[args.policy]
      if (!policy) throw new ToolError(`Unknown policy. Choose one of: ${Object.keys(POLICIES).join(', ')}.`)
      return {
        title: policy.title,
        url: `${base}/policies/${args.policy}`,
        updated: policy.updated ?? null,
        intro: policy.intro ?? null,
        sections: policy.sections.map((s) => ({ heading: s.heading, text: s.body })),
      }
    },
  },
]

const TOOLS_BY_NAME = new Map(TOOLS.map((t) => [t.name, t]))
/** Tool descriptions as sent to clients (without the run function). */
export const TOOL_LIST = TOOLS.map(({ run: _run, ...tool }) => tool)

const reply = (id, result) => ({ jsonrpc: '2.0', id, result })
const failure = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data && { data }) } })

async function callTool(params) {
  const tool = TOOLS_BY_NAME.get(params?.name)
  if (!tool) return { error: [-32602, `Unknown tool: ${params?.name}`] }
  const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {}
  try {
    const data = await tool.run(siteUrl(), args)
    return { result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data } }
  } catch (err) {
    if (!(err instanceof ToolError)) console.error('[mcp]', tool.name, err.message)
    const text = err instanceof ToolError ? err.message : 'The catalogue is unavailable right now. Please try again shortly.'
    return { result: { content: [{ type: 'text', text }], isError: true } }
  }
}

/** Handle one JSON-RPC message; returns the response, or null for notifications. */
export async function handleMessage(message, headerVersion) {
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return failure(message?.id, -32600, 'Invalid Request')
  }
  if (message.id === undefined) return null // notifications (initialized, cancelled…) need no answer

  const { id, method } = message
  const params = message.params ?? {}

  if (method === 'initialize') {
    const asked = params.protocolVersion
    return reply(id, {
      protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : LEGACY_VERSIONS[0],
      capabilities: CAPABILITIES,
      serverInfo: SERVER_INFO,
      instructions: INSTRUCTIONS,
    })
  }

  const requested = params._meta?.['io.modelcontextprotocol/protocolVersion'] ?? headerVersion ?? null
  if (requested && !SUPPORTED_VERSIONS.includes(requested)) {
    return failure(id, -32022, 'Unsupported protocol version', { supported: SUPPORTED_VERSIONS, requested })
  }
  const done = (result) => reply(id, requested === CURRENT_VERSION ? { resultType: 'complete', ...result } : result)

  switch (method) {
    case 'server/discover':
      return done({
        supportedVersions: SUPPORTED_VERSIONS,
        capabilities: CAPABILITIES,
        instructions: INSTRUCTIONS,
        _meta: { 'io.modelcontextprotocol/serverInfo': SERVER_INFO },
      })
    case 'ping':
      return done({})
    case 'tools/list':
      return done({ tools: TOOL_LIST })
    case 'tools/call': {
      const { result, error } = await callTool(params)
      return error ? failure(id, ...error) : done(result)
    }
    default:
      return failure(id, -32601, `Method not found: ${method}`)
  }
}

/* ---------- HTTP ---------- */

const router = Router()
const limiter = createRateLimiter({ windowMs: 60_000, max: 120 })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': 'MCP-Protocol-Version, Mcp-Session-Id',
}

router.options('/mcp', (_req, res) => {
  res
    .set({
      ...CORS,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
      'Access-Control-Max-Age': '86400',
    })
    .sendStatus(204)
})

// No server-initiated stream and no sessions: only POST is used.
router.all('/mcp', (req, res, next) => {
  if (req.method === 'POST') return next()
  res.set({ ...CORS, Allow: 'POST, OPTIONS' }).status(405).json(failure(null, -32000, 'Method not allowed: send JSON-RPC requests with POST.'))
})

router.post('/mcp', express.json({ limit: '64kb' }), async (req, res) => {
  res.set(CORS)
  const rate = limiter(clientIp(req))
  if (!rate.allowed) {
    return res.set('Retry-After', String(rate.retryAfterSec)).status(429).json(failure(null, -32000, 'Too many requests'))
  }
  const headerVersion = req.get('mcp-protocol-version') || null
  try {
    if (Array.isArray(req.body)) {
      const replies = (await Promise.all(req.body.map((m) => handleMessage(m, headerVersion)))).filter(Boolean)
      return replies.length ? res.json(replies) : res.status(202).end()
    }
    const response = await handleMessage(req.body, headerVersion)
    return response ? res.json(response) : res.status(202).end()
  } catch (err) {
    console.error('[mcp]', err.message)
    return res.status(500).json(failure(req.body?.id, -32603, 'Internal error'))
  }
})

// Malformed JSON body.
router.use('/mcp', (err, _req, res, next) => {
  if (err?.type !== 'entity.parse.failed' && err?.type !== 'entity.too.large') return next(err)
  res.set(CORS).status(400).json(failure(null, -32700, 'Parse error'))
})

export default router
