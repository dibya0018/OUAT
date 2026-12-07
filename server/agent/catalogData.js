/**
 * Catalogue data for server-rendered pages, llms.txt, the sitemap and the MCP server.
 * Lists are cached for a minute so busy pages don't query the database on every request;
 * if the database is briefly unreachable, the last good copy is used.
 */
import { fetchCollections, fetchProductBySlug, listActiveProducts } from '../routes/catalog.js'
import { SHOP_MENU } from '../../src/lib/collections.js'
import { offerFor, packOptions } from '../../src/lib/productOffer.js'
import { absoluteUrl } from '../../src/lib/structuredData.js'

const TTL_MS = 60_000

function cached(load) {
  let value
  let expiresAt = 0
  let inflight = null
  return async function get() {
    if (Date.now() < expiresAt) return value
    inflight ??= load()
      .then((v) => {
        value = v
        expiresAt = Date.now() + TTL_MS
        return v
      })
      .finally(() => {
        inflight = null
      })
    try {
      return await inflight
    } catch (err) {
      if (value !== undefined) return value
      throw err
    }
  }
}

/** Active products, featured first. */
export const getProducts = cached(listActiveProducts)

const getCollectionRows = cached(fetchCollections)

/** Collections in Shop-menu order (then any others). */
export async function getCollections() {
  const rows = await getCollectionRows()
  const rank = (slug) => {
    const i = SHOP_MENU.findIndex((m) => m.slug === slug)
    return i === -1 ? SHOP_MENU.length : i
  }
  return [...rows].sort((a, b) => rank(a.slug) - rank(b.slug))
}

/** An active product by slug, or null. Falls back to the database for products added in the last minute. */
export async function getProduct(slug) {
  const wanted = String(slug).toLowerCase()
  const hit = (await getProducts()).find((p) => p.slug === wanted)
  return hit ?? fetchProductBySlug(wanted)
}

/** Resolve a promise, or use `fallback` if it fails (e.g. database down): pages still render. */
export async function orFallback(promise, fallback) {
  try {
    return await promise
  } catch (err) {
    console.warn('[agent] catalogue unavailable:', err.message)
    return fallback
  }
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
export const formatInr = (n) => `₹${inr.format(Number(n) || 0)}`

/** What a product sells for now and whether it can be ordered (unknown stock counts as in stock). */
export function productOffer(product) {
  const offer = offerFor(product)
  return { price: offer.price, compareAtPrice: offer.compareAtPrice, inStock: offer.stock == null || offer.stock > 0 }
}

/** Absolute photo URLs; inline (data:) images are skipped. */
export function productImageUrls(siteUrl, product) {
  return (product.images ?? []).map((i) => absoluteUrl(siteUrl, i?.src)).filter(Boolean)
}

/** Text with one item per line; bullets ("•", "-") and blank lines removed. */
export function textLines(text) {
  return String(text ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*[•\-*]\s*/, '').trim())
    .filter(Boolean)
}

/** Short version of a product for lists. */
export function productSummary(siteUrl, product) {
  const { price, compareAtPrice, inStock } = productOffer(product)
  return {
    slug: product.slug,
    name: product.name,
    url: `${siteUrl}/product/${product.slug}`,
    collection: product.collection,
    price,
    compareAtPrice,
    currency: 'INR',
    inStock,
    summary: product.shortStory ?? '',
    image: productImageUrls(siteUrl, product)[0] ?? null,
  }
}

/** Everything an agent needs to describe or recommend one product. */
export function productDetails(siteUrl, product) {
  const d = product.details ?? {}
  return {
    ...productSummary(siteUrl, product),
    description: product.description ?? '',
    madeFrom: product.origin || null,
    colour: product.colour || null,
    material: d.material || null,
    size: d.size || null,
    shipping: d.shipping || null,
    options: packOptions(product).map((o) => {
      const offer = offerFor(product, o.size)
      return {
        size: o.size,
        price: offer.price,
        compareAtPrice: offer.compareAtPrice,
        inStock: offer.stock == null || offer.stock > 0,
      }
    }),
    benefits: Array.isArray(d.benefits) ? d.benefits.filter(Boolean) : [],
    care: textLines(d.care),
    sections: (Array.isArray(d.sections) ? d.sections : [])
      .filter((s) => s?.title && s?.content)
      .map((s) => ({ title: String(s.title), lines: textLines(s.content) })),
    note: d.note?.content ? { title: d.note.title || 'Note', text: String(d.note.content) } : null,
    images: productImageUrls(siteUrl, product),
  }
}
