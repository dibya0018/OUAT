/**
 * Tools for AI agents running in the visitor's browser (WebMCP, see webmcp.js), registered as soon
 * as the page's script runs:
 *   - catalogue: search_products, get_product, list_collections, get_policy. Same tools as the MCP
 *     server at /mcp (src/lib/storeTools.js), forwarded to it.
 *   - this visit: view_cart, add_to_cart, update_cart, open_page. They act on the page itself, through
 *     the bridge that <AgentBridge> connects once React has rendered.
 * Paying stays with the customer: no tool places an order.
 */
import { apiBase } from './api'
import { offerFor, packOptions } from './productOffer'
import { SITE } from './site'
import { CATALOGUE_TOOLS } from './storeTools'
import { registerTools } from './webmcp'
import { getProductBySlug } from '../services/productService'

/* ---------- Bridge to the React app ---------- */

/** { cart, navigate }, filled in by <AgentBridge>. */
const bridge = {}
let bridgeConnected
const bridgeReady = new Promise((resolve) => {
  bridgeConnected = resolve
})

/** Called by <AgentBridge> on every change of the cart or router. */
export function connectAgentBridge({ cart, navigate }) {
  bridge.cart = cart
  bridge.navigate = navigate
  bridgeConnected()
}

async function app() {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('The page is still loading. Try again in a moment.')), 10_000))
  await Promise.race([bridgeReady, timeout])
  return bridge
}

/* ---------- Helpers ---------- */

const fail = (error) => ({ ok: false, error })
const absolute = (path) => `${SITE.url}${path}`
const cleanSlug = (value) => String(value ?? '').trim().replace(/^.*\/product\//, '').replace(/[/?#].*$/, '').toLowerCase()

function wholeNumber(value, { min, max, fallback }) {
  if (value == null || value === '') return fallback
  const n = Math.trunc(Number(value))
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : null
}

/** The MCP server's URL: same host as the API (VITE_API_BASE_URL), at /mcp. */
const mcpUrl = () => `${apiBase().replace(/\/api$/, '')}/mcp`

/** Run a catalogue tool on the MCP server and return its result (or { ok: false, error }). */
async function callStoreTool(name, args) {
  try {
    const res = await fetch(mcpUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args ?? {} } }),
    })
    const body = await res.json().catch(() => null)
    if (!res.ok || !body?.result) return fail(body?.error?.message ?? `The store did not answer (HTTP ${res.status}). Try again shortly.`)
    if (body.result.isError) return fail(body.result.content?.[0]?.text ?? 'The request failed.')
    return body.result.structuredContent
  } catch {
    return fail('The store could not be reached. Check the connection and try again.')
  }
}

function cartSummary(cart) {
  return {
    items: cart.lines.map((line) => ({
      key: line.key,
      name: line.name,
      size: line.option ?? null,
      gift: Boolean(line.gift),
      unitPrice: line.price,
      quantity: line.qty,
      lineTotal: line.price * line.qty,
      url: line.slug ? absolute(`/product/${line.slug}`) : null,
    })),
    itemCount: cart.count,
    subtotal: cart.subtotal,
    currency: 'INR',
    note: 'Shipping and any discount are worked out at checkout, where the customer pays.',
    checkoutUrl: absolute('/checkout'),
  }
}

/* ---------- Tools ---------- */

const catalogueTool = (definition) => ({ ...definition, execute: (input) => callStoreTool(definition.name, input) })

const TOOLS = [
  catalogueTool(CATALOGUE_TOOLS.search_products),
  catalogueTool(CATALOGUE_TOOLS.get_product),
  catalogueTool(CATALOGUE_TOOLS.list_collections),
  catalogueTool(CATALOGUE_TOOLS.get_policy),
  {
    name: 'view_cart',
    title: 'View cart',
    description: "What is in the customer's cart on this site: each item with its key, size, quantity and price in INR, and the subtotal.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    async execute() {
      const { cart } = await app()
      return cartSummary(cart)
    },
  },
  {
    name: 'add_to_cart',
    title: 'Add to cart',
    description:
      "Add a product to the customer's cart on this site and show the cart. Does not buy anything: the customer reviews the cart and pays at checkout.",
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'The product slug, from search_products or the product URL, e.g. "valley-of-flowers".' },
        quantity: { type: 'integer', minimum: 1, maximum: 99, description: 'How many (default 1).' },
        size: { type: 'string', description: 'Size or pack option, for products that have them (get_product lists them). Default: the standard option.' },
        gift: { type: 'boolean', description: 'Gift-wrap this item.' },
      },
      required: ['slug'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false },
    async execute(input = {}) {
      const slug = cleanSlug(input.slug)
      if (!slug) return fail('Give the product slug, e.g. "valley-of-flowers". search_products returns it.')
      const qty = wholeNumber(input.quantity, { min: 1, max: 99, fallback: 1 })
      if (qty == null) return fail('quantity must be a whole number from 1 to 99.')

      const product = await getProductBySlug(slug)
      if (!product) return fail(`No product with slug "${slug}". Use search_products to find one.`)

      const options = packOptions(product)
      let size
      if (input.size != null && String(input.size).trim()) {
        const wanted = String(input.size).trim().toLowerCase()
        size = options.find((o) => o.size.toLowerCase() === wanted)?.size
        if (!size) {
          return fail(
            options.length
              ? `"${input.size}" is not an option for ${product.name}. Choose one of: ${options.map((o) => o.size).join(', ')}.`
              : `${product.name} comes in one size only: leave size out.`,
          )
        }
      }
      const offer = offerFor(product, size)
      if (offer.stock != null && offer.stock <= 0) return fail(`${product.name}${offer.option ? ` (${offer.option})` : ''} is sold out.`)

      const { cart } = await app()
      cart.addItem(product, { qty, gift: Boolean(input.gift), option: offer.option ?? undefined, open: true })
      return {
        ok: true,
        added: { name: product.name, size: offer.option ?? null, quantity: qty, unitPrice: offer.price, currency: 'INR' },
        next: 'The cart is open on the page. Use view_cart to see everything in it; the customer pays at checkout.',
      }
    },
  },
  {
    name: 'update_cart',
    title: 'Change cart quantity',
    description: "Change how many of a cart item the customer wants, or remove it with quantity 0. Get the item's key from view_cart.",
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'The item key from view_cart.' },
        quantity: { type: 'integer', minimum: 0, maximum: 99, description: 'New quantity; 0 removes the item.' },
      },
      required: ['key', 'quantity'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false },
    async execute(input = {}) {
      const { cart } = await app()
      const line = cart.lines.find((l) => l.key === input.key)
      if (!line) return fail('No cart item with that key. Use view_cart to get the keys.')
      const qty = wholeNumber(input.quantity, { min: 0, max: 99, fallback: null })
      if (qty == null) return fail('quantity must be a whole number from 0 to 99.')
      cart.setQty(line.key, qty)
      return { ok: true, name: line.name, quantity: qty, removed: qty === 0 }
    },
  },
  {
    name: 'open_page',
    title: 'Open a page',
    description:
      'Show the customer a page of this site, e.g. a product ("/product/valley-of-flowers"), a collection ("/candles"), "/shop", "/cart" or "/checkout".',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Path on this site, starting with "/", or a full URL of this site.' } },
      required: ['path'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    async execute(input = {}) {
      let url
      try {
        url = new URL(String(input.path ?? ''), window.location.origin)
      } catch {
        return fail('Give a path on this site, e.g. "/shop".')
      }
      const sameSite = url.origin === window.location.origin || url.origin === new URL(SITE.url).origin
      if (!sameSite || url.pathname.startsWith('/admin')) return fail('Only pages of this store can be opened.')
      const { navigate } = await app()
      navigate(url.pathname + url.search + url.hash)
      return { ok: true, url: absolute(url.pathname + url.search) }
    },
  },
]

let registered = false

/** Register the tools once per page load. */
export function registerAgentTools() {
  if (registered) return
  registered = true
  registerTools(TOOLS)
}
