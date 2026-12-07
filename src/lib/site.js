import { BRAND } from './brand.js'

export { IMPACT_FACTS, IMPACT_PER_KG, NAV_LINKS, POLICY_LINKS, SAME_AS } from './brand.js'

/**
 * Public URL of the storefront, used for canonical, Open Graph and JSON-LD links.
 * APP_ENV=local (in .env) → this local site, but only on the Vite dev server, so a production
 * build can never ship localhost links. Otherwise → SITE_URL (the live site).
 */
function resolveSiteUrl() {
  const env = import.meta.env
  const local = String(env.APP_ENV ?? '').trim().toLowerCase() === 'local'
  if (local && env.DEV) {
    if (typeof window !== 'undefined') return window.location.origin
    return String(env.LOCAL_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '')
  }
  return String(env.SITE_URL || 'https://ouatworld.com').replace(/\/+$/, '')
}

/** Brand constants (see brand.js) plus the values that depend on the build environment. */
export const SITE = {
  ...BRAND,
  url: resolveSiteUrl(),
  whatsappNumber: import.meta.env.VITE_WHATSAPP_NUMBER || '',
}
