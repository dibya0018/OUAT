/**
 * schema.org JSON-LD builders, shared by the pages' <Seo> and the server, so the structured data
 * in the server's HTML matches what React renders. Plain module: Node imports it too.
 */
import { BRAND, SAME_AS } from './brand.js'
import { PAGE_META } from './pageMeta.js'

const CONTEXT = 'https://schema.org'
const BUSINESS_NAME = `${BRAND.name} ${BRAND.longName}`

export const organizationId = (siteUrl) => `${siteUrl}/#organization`
export const websiteId = (siteUrl) => `${siteUrl}/#website`

/** `/images/x.png` → `https://site/images/x.png`; inline data: images are dropped. */
export function absoluteUrl(siteUrl, src) {
  if (!src || String(src).startsWith('data:')) return null
  return /^https?:\/\//i.test(src) ? src : `${siteUrl}${src.startsWith('/') ? '' : '/'}${src}`
}

export function graph(...nodes) {
  return { '@context': CONTEXT, '@graph': nodes.filter(Boolean) }
}

export function organizationNode(siteUrl) {
  return {
    '@type': 'Organization',
    '@id': organizationId(siteUrl),
    name: BUSINESS_NAME,
    alternateName: [BRAND.name, BRAND.longName],
    url: `${siteUrl}/`,
    logo: `${siteUrl}/images/ouat-logo.png`,
    description: BRAND.summary,
    email: BRAND.email,
    telephone: BRAND.phone,
    founder: { '@type': 'Person', name: BRAND.founder },
    address: { '@type': 'PostalAddress', addressRegion: 'Goa', addressCountry: 'IN' },
    areaServed: 'IN',
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      email: BRAND.email,
      telephone: BRAND.phone,
      areaServed: 'IN',
    },
    sameAs: SAME_AS,
  }
}

export function websiteNode(siteUrl) {
  return {
    '@type': 'WebSite',
    '@id': websiteId(siteUrl),
    url: `${siteUrl}/`,
    name: BUSINESS_NAME,
    description: BRAND.summary,
    inLanguage: 'en-IN',
    publisher: { '@id': organizationId(siteUrl) },
  }
}

/** The page itself. `type` may be a WebPage subtype: AboutPage, ContactPage, CollectionPage… */
export function webPageNode(siteUrl, { path, name, description, type = 'WebPage', about }) {
  const url = `${siteUrl}${path}`
  return {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name,
    ...(description && { description }),
    inLanguage: 'en-IN',
    isPartOf: { '@id': websiteId(siteUrl) },
    ...(about && { about }),
  }
}

/** Homepage: the business, the site and the page. */
export function homeJsonLd(siteUrl) {
  const org = { '@id': organizationId(siteUrl) }
  return graph(
    organizationNode(siteUrl),
    websiteNode(siteUrl),
    webPageNode(siteUrl, { path: '/', name: BUSINESS_NAME, description: PAGE_META.home.description, about: org }),
  )
}

/** Products as an ordered list (collection and shop pages). */
export function itemListNode(siteUrl, products) {
  return {
    '@type': 'ItemList',
    numberOfItems: products.length,
    itemListElement: products.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${siteUrl}/product/${p.slug}`,
      name: p.name,
    })),
  }
}

/** One product with its offer. `price` is what it sells for now (default size / pack). */
export function productJsonLd(siteUrl, { product, price, inStock, rating }) {
  const url = `${siteUrl}/product/${product.slug}`
  const images = (product.images ?? []).map((i) => absoluteUrl(siteUrl, i?.src)).filter(Boolean)
  return {
    '@context': CONTEXT,
    '@type': 'Product',
    name: product.name,
    description: product.shortStory,
    sku: product.id,
    url,
    brand: { '@type': 'Brand', name: BUSINESS_NAME },
    ...(images.length && { image: images }),
    ...(product.details?.material && { material: product.details.material }),
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: BRAND.currency,
      price,
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: BUSINESS_NAME },
    },
    ...(rating?.count > 0 && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: rating.average,
        reviewCount: rating.count,
      },
    }),
  }
}
