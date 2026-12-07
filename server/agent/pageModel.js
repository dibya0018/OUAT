/**
 * What each storefront URL is, for the server's response before any JavaScript runs:
 * its status (200, 301 or a real 404), head tags, a plain-text copy of the page's content and its
 * JSON-LD. render.js turns the result into HTML (for browsers and crawlers) or Markdown (for agents).
 * Routes mirror src/App.jsx; keep the two in step.
 *
 * A page is { path, title, description, noIndex, type, image, h1, intro[], sections[], jsonLd },
 * where a section is { heading, text[], items[{ label, href, note }] }.
 */
import { BRAND, IMPACT_FACTS, IMPACT_PER_KG } from '../../src/lib/brand.js'
import { PAGE_META } from '../../src/lib/pageMeta.js'
import { COLLECTION_PATHS, getCollectionPath } from '../../src/lib/collections.js'
import { POLICIES } from '../../src/pages/policies/policyContent.js'
import {
  graph,
  homeJsonLd,
  itemListNode,
  organizationId,
  organizationNode,
  productJsonLd,
  webPageNode,
} from '../../src/lib/structuredData.js'
import {
  formatInr,
  getCollections,
  getProduct,
  getProducts,
  orFallback,
  productDetails,
  productOffer,
} from './catalogData.js'

const BUSINESS_NAME = `${BRAND.name} ${BRAND.longName}`

/** Same format as src/components/Seo.jsx. */
export const fullTitle = (title) => (title ? `${title} | ${BRAND.name}` : `${BRAND.name} | ${BRAND.longName}`)

/** Pages with forms or private data: real pages (200), but nothing to describe. Mirrors each page's <Seo>. */
const UTILITY_PAGES = {
  '/login': { title: 'Sign in', description: 'Sign in to your O.U.A.T. account.' },
  '/register': { title: 'Create account', description: 'Register for an O.U.A.T. account.' },
  '/forgot-password': { title: 'Forgot password', description: 'Reset your O.U.A.T. account password.', noIndex: true },
  '/reset-password': { title: 'Reset password', description: 'Choose a new password for your O.U.A.T. account.', noIndex: true },
  '/account': { title: 'Your account', description: 'Your O.U.A.T. account and orders.' },
  '/cart': { title: 'Cart', description: 'Review the pieces in your cart.', noIndex: true },
  '/checkout': { title: 'Checkout', description: 'Complete your order.', noIndex: true },
}

const truncate = (text, max = 160) => {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim()
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s
}

function productItem(product) {
  const { price, inStock } = productOffer(product)
  const parts = [formatInr(price), inStock ? null : 'sold out', truncate(product.shortStory, 140)].filter(Boolean)
  return { label: product.name, href: `/product/${product.slug}`, note: parts.join(' · ') }
}

function contactItems() {
  return [
    { label: BRAND.email, href: `mailto:${BRAND.email}`, note: 'Email' },
    { label: BRAND.phone, href: BRAND.phoneHref, note: 'Phone' },
    { label: `Instagram @${BRAND.instagramHandle}`, href: BRAND.instagramUrl },
    { label: `Studio: ${BRAND.location}` },
  ]
}

function staticPage(key, path, page) {
  const meta = PAGE_META[key]
  return { path, title: fullTitle(meta.title), description: meta.description, ...page }
}

async function homePage(siteUrl) {
  const [collections, products] = await Promise.all([orFallback(getCollections(), []), orFallback(getProducts(), [])])
  return staticPage('home', '/', {
    h1: `${BUSINESS_NAME}: upcycled glassware, candles, kitchenware and jewellery from Goa`,
    intro: [BRAND.tagline, BRAND.summary],
    sections: [
      {
        heading: 'Shop by collection',
        items: [
          { label: 'Shop all', href: '/shop', note: 'Every piece in the catalogue' },
          ...collections.map((c) => ({ label: c.name, href: getCollectionPath(c.slug), note: c.tagline || truncate(c.description) })),
        ],
      },
      products.length && { heading: 'Featured pieces', items: products.slice(0, 8).map(productItem) },
      {
        heading: 'About us',
        text: [PAGE_META.story.description],
        items: [{ label: 'Our story', href: '/about' }],
      },
      {
        heading: 'Our impact',
        items: [...IMPACT_FACTS.map((f) => ({ label: `${f.value}: ${f.label}` })), { label: 'How we measure it', href: '/impact' }],
      },
      {
        heading: 'Gifting & B2B',
        text: [PAGE_META.b2b.description],
        items: [{ label: 'Corporate gifting enquiries', href: '/gifting-b2b' }],
      },
    ],
    jsonLd: homeJsonLd(siteUrl),
  })
}

async function shopPage(siteUrl) {
  const [collections, products] = await Promise.all([orFallback(getCollections(), []), orFallback(getProducts(), [])])
  const meta = PAGE_META.shop
  return staticPage('shop', '/shop', {
    h1: 'Shop upcycled glass',
    intro: [meta.description, 'Prices are in Indian rupees (INR). We ship within India.'],
    sections: collections.map((c) => ({
      heading: c.name,
      text: [c.description].filter(Boolean),
      items: [
        ...products.filter((p) => p.collection === c.slug).map(productItem),
        { label: `All ${c.name}`, href: getCollectionPath(c.slug) },
      ],
    })),
    jsonLd: graph(
      webPageNode(siteUrl, { path: '/shop', name: fullTitle(meta.title), description: meta.description, type: 'CollectionPage' }),
      itemListNode(siteUrl, products),
    ),
  })
}

async function collectionPage(siteUrl, slug) {
  const [collections, products] = await Promise.all([orFallback(getCollections(), []), orFallback(getProducts(), [])])
  const collection = collections.find((c) => c.slug === slug) ?? { slug, name: slug.replace(/-/g, ' '), description: '' }
  const path = getCollectionPath(slug)
  const items = products.filter((p) => p.collection === slug)
  return {
    path,
    title: fullTitle(collection.name),
    description: collection.description ?? '',
    h1: collection.name,
    intro: [collection.tagline, collection.description].filter(Boolean),
    sections: [
      { heading: items.length === 1 ? '1 piece' : `${items.length} pieces`, items: items.map(productItem) },
      {
        heading: 'Other collections',
        items: [
          ...collections.filter((c) => c.slug !== slug).map((c) => ({ label: c.name, href: getCollectionPath(c.slug) })),
          { label: 'Shop all', href: '/shop' },
        ],
      },
    ],
    jsonLd: graph(
      webPageNode(siteUrl, { path, name: fullTitle(collection.name), description: collection.description, type: 'CollectionPage' }),
      itemListNode(siteUrl, items),
    ),
  }
}

async function productPage(siteUrl, slug) {
  const product = await getProduct(slug)
  if (!product) return null
  const p = productDetails(siteUrl, product)
  const collections = await orFallback(getCollections(), [])
  const collection = collections.find((c) => c.slug === product.collection)

  const facts = [
    { label: `Price: ${formatInr(p.price)}${p.compareAtPrice ? ` (was ${formatInr(p.compareAtPrice)})` : ''}` },
    { label: `Availability: ${p.inStock ? 'in stock' : 'sold out'}` },
    ...p.options.map((o) => ({ label: `${o.size}: ${formatInr(o.price)}${o.inStock ? '' : ' (sold out)'}` })),
    p.madeFrom && { label: `Made from: ${p.madeFrom}` },
    p.material && { label: `Material: ${p.material}` },
    p.size && { label: `Size: ${p.size}` },
    p.colour && { label: `Colour: ${p.colour}` },
    p.shipping && { label: `Shipping: ${p.shipping}` },
  ].filter(Boolean)

  const description = p.description && p.description !== p.summary ? p.description.split(/\n{2,}/) : []
  return {
    path: `/product/${product.slug}`,
    title: fullTitle(product.name),
    description: p.summary,
    type: 'product',
    image: p.image,
    h1: product.name,
    intro: [p.summary],
    sections: [
      { heading: 'Price and details', items: facts },
      description.length && { heading: 'Description', text: description },
      p.benefits.length && { heading: 'Key benefits', items: p.benefits.map((b) => ({ label: b })) },
      ...p.sections.map((s) => ({ heading: s.title, items: s.lines.map((l) => ({ label: l })) })),
      p.care.length && { heading: 'Care', items: p.care.map((l) => ({ label: l })) },
      p.note && { heading: p.note.title, text: [p.note.text] },
      {
        heading: 'More pieces',
        items: [
          collection && { label: `More ${collection.name}`, href: getCollectionPath(collection.slug) },
          { label: 'Shop all', href: '/shop' },
        ].filter(Boolean),
      },
    ],
    images: p.images,
    jsonLd: productJsonLd(siteUrl, { product, price: p.price, inStock: p.inStock }),
  }
}

function storyPage(siteUrl) {
  const meta = PAGE_META.story
  return staticPage('story', '/about', {
    h1: `About ${BRAND.name}: our story`,
    intro: [meta.description, 'Giving discarded bottles a new life through thoughtful design and creative upcycling.'],
    sections: [
      {
        heading: 'How a bottle becomes a piece',
        items: [
          { label: 'Collected', note: 'Bottles are collected from restaurants, bars and homes across Goa, sorted by colour and washed.' },
          { label: 'Hand-cut', note: 'Each bottle is scored, cut and ground by hand. No remelting, so the glass keeps its original character.' },
          { label: 'Finished', note: 'Rims are polished, candles poured, lids fitted. The bottle leaves the studio as something new.' },
        ],
      },
      {
        heading: 'Keep reading',
        items: [
          { label: 'Our impact', href: '/impact' },
          { label: 'Shop the collection', href: '/shop' },
          { label: 'Contact the studio', href: '/contact' },
        ],
      },
    ],
    jsonLd: graph(
      webPageNode(siteUrl, { path: '/about', name: fullTitle(meta.title), description: meta.description, type: 'AboutPage', about: { '@id': organizationId(siteUrl) } }),
      organizationNode(siteUrl),
    ),
  })
}

function impactPage(siteUrl) {
  const meta = PAGE_META.impact
  return staticPage('impact', '/impact', {
    h1: 'Our impact',
    intro: [meta.description],
    sections: [
      { heading: 'In numbers', items: IMPACT_FACTS.map((f) => ({ label: `${f.value}: ${f.label}` })) },
      { heading: 'For every 1 kg of upcycled glass', items: IMPACT_PER_KG.map((f) => ({ label: `${f.value} ${f.label}` })) },
      { heading: 'Keep reading', items: [{ label: 'Our story', href: '/about' }, { label: 'Shop the collection', href: '/shop' }] },
    ],
    jsonLd: graph(webPageNode(siteUrl, { path: '/impact', name: fullTitle(meta.title), description: meta.description })),
  })
}

function b2bPage(siteUrl) {
  const meta = PAGE_META.b2b
  return staticPage('b2b', '/gifting-b2b', {
    h1: 'Corporate gifting and B2B orders',
    intro: [meta.description],
    sections: [
      {
        heading: 'Enquire',
        text: ['Tell us the occasion, quantity and date, and the studio will put together options.'],
        items: [...contactItems().slice(0, 2), { label: 'Send an enquiry', href: '/contact' }],
      },
    ],
    jsonLd: graph(webPageNode(siteUrl, { path: '/gifting-b2b', name: fullTitle(meta.title), description: meta.description })),
  })
}

function contactPage(siteUrl) {
  const meta = PAGE_META.contact
  return staticPage('contact', '/contact', {
    h1: `Contact ${BRAND.name}`,
    intro: [meta.description],
    sections: [
      { heading: 'Reach the studio', items: contactItems() },
      {
        heading: 'Orders and returns',
        items: [
          { label: 'Shipping policy', href: '/policies/shipping' },
          { label: 'Refund and returns policy', href: '/policies/returns' },
        ],
      },
    ],
    jsonLd: graph(
      webPageNode(siteUrl, { path: '/contact', name: fullTitle(meta.title), description: meta.description, type: 'ContactPage', about: { '@id': organizationId(siteUrl) } }),
      organizationNode(siteUrl),
    ),
  })
}

function policyPage(siteUrl, slug) {
  const policy = POLICIES[slug]
  if (!policy) return null
  const path = `/policies/${slug}`
  return {
    path,
    title: fullTitle(policy.title),
    description: policy.description,
    h1: policy.title,
    intro: [policy.intro, policy.updated && `Last updated: ${policy.updated}`].filter(Boolean),
    sections: [
      ...policy.sections.map((s) => ({ heading: s.heading, text: s.body.split('\n').map((l) => l.trim()).filter(Boolean) })),
      {
        heading: 'Other policies',
        items: Object.entries(POLICIES)
          .filter(([key]) => key !== slug)
          .map(([key, p]) => ({ label: p.title, href: `/policies/${key}` })),
      },
    ],
    jsonLd: graph(webPageNode(siteUrl, { path, name: fullTitle(policy.title), description: policy.description })),
  }
}

function utilityPage(path, meta) {
  return { path, title: fullTitle(meta.title), description: meta.description, noIndex: Boolean(meta.noIndex), h1: meta.title, intro: [meta.description], sections: [] }
}

function passportPage(id) {
  return {
    path: `/passport/${encodeURIComponent(id)}`,
    title: fullTitle(`Bottle passport ${id}`),
    description: 'The story of the bottle this O.U.A.T. piece was made from.',
    noIndex: true,
    h1: `Bottle passport ${id}`,
    intro: ['Every O.U.A.T. piece comes with a passport telling the story of the bottle it was made from.'],
    sections: [],
  }
}

export function notFoundPage(path) {
  return {
    path,
    title: fullTitle('Page not found'),
    description: 'The page you were looking for has moved on.',
    noIndex: true,
    h1: 'Page not found',
    intro: ['Like a bottle after its first life, the page you were looking for isn’t here any more.'],
    sections: [
      {
        heading: 'Try instead',
        items: [
          { label: 'Home', href: '/' },
          { label: 'Shop the collection', href: '/shop' },
          { label: 'Contact', href: '/contact' },
        ],
      },
    ],
  }
}

const STATIC_PAGES = {
  '/': homePage,
  '/shop': shopPage,
  '/about': storyPage,
  '/impact': impactPage,
  '/gifting-b2b': b2bPage,
  '/contact': contactPage,
}

const COLLECTION_BY_PATH = Object.fromEntries(Object.entries(COLLECTION_PATHS).map(([slug, p]) => [p, slug]))

/**
 * Resolve a decoded URL path (no trailing slash, no query) to one of:
 *   { status: 301, redirect }            permanent redirect
 *   { status: 200 | 404, page }          page to render
 *   { status: 200, appOnly: true }       admin screens: the app shell only, never indexed
 * Throws if the catalogue is unreachable and the answer depends on it (a product page).
 */
export async function resolvePage(rawPath, siteUrl) {
  const path = rawPath.toLowerCase()
  const segments = path.split('/').filter(Boolean)
  const found = (page) => (page ? { status: 200, page } : { status: 404, page: notFoundPage(path) })

  if (STATIC_PAGES[path]) return found(await STATIC_PAGES[path](siteUrl))
  if (COLLECTION_BY_PATH[path]) return found(await collectionPage(siteUrl, COLLECTION_BY_PATH[path]))
  if (UTILITY_PAGES[path]) return found(utilityPage(path, UTILITY_PAGES[path]))
  if (path === '/story') return { status: 301, redirect: '/about' }
  if (segments[0] === 'admin') return { status: 200, appOnly: true }

  if (segments.length === 2) {
    const [section, slug] = segments
    if (section === 'product') return found(await productPage(siteUrl, slug))
    if (section === 'policies') return found(policyPage(siteUrl, slug))
    if (section === 'shop') return { status: 301, redirect: getCollectionPath(slug) }
    // Passport ids are checked by the page itself; the server doesn't look them up.
    if (section === 'passport') return found(passportPage(rawPath.split('/').filter(Boolean)[1]))
  }
  return found(null)
}
