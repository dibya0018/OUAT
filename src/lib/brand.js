/**
 * Brand-wide constants and copy, shared by the storefront and the server (server-rendered page
 * copies, llms.txt, the MCP server). Plain module with no import.meta.env, so Node can import it;
 * the site URL is worked out in site.js (browser) and server/lib/appEnv.js (server).
 * Keep approved claims here so wording stays consistent and on-brand.
 */
export const BRAND = {
  name: 'O.U.A.T.',
  longName: 'Once Upon A Time',
  tagline: 'Welcome to the World where creativity meets Consciousness!',
  secondaryLines: ['Once discarded. Now designed.', 'Once Upon A Time… a bottle. Now, a glass.'],
  summary:
    'Premium glassware, candles, kitchen pieces and jewellery made from reclaimed bottles by a women-led studio in Goa.',
  founder: 'Atika Gaur',
  location: 'Goa, India',
  email: 'info@indieyaa.com',
  phone: '+91 78386 15859',
  phoneHref: 'tel:+917838615859',
  instagramHandle: 'ouat_goa',
  instagramUrl: 'https://www.instagram.com/ouat_goa/',
  currency: 'INR',
}

/**
 * The business's own profiles on other sites (JSON-LD `sameAs`), so agents can tell they are the
 * same business. Add Facebook, LinkedIn, Google Business, marketplace pages… here when they exist.
 */
export const SAME_AS = [BRAND.instagramUrl]

/** The only sustainability claims approved for use on the site. */
export const IMPACT_FACTS = [
  {
    value: '6,000+',
    label: 'glass bottles given a second life',
  },
  {
    value: 'Low-energy',
    label: 'glass is upcycled without remelting',
  },
  {
    value: 'Goa',
    label: 'handcrafted by local artisans',
  },
]

/** Savings per 1 kg of upcycled glass, as published on ouatworld.com/about. */
export const IMPACT_PER_KG = [
  { value: '1.2 kg', label: 'raw materials saved' },
  { value: '0.105 kg', label: 'fuel saved' },
  { value: '0.9 kg', label: 'CO₂ emissions reduced' },
]

export const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/shop', label: 'Shop' },
  { to: '/story', label: 'Our Story' },
  { to: '/impact', label: 'Impact' },
  { to: '/gifting-b2b', label: 'Gifting & B2B' },
  { to: '/contact', label: 'Contact' },
]

export const POLICY_LINKS = [
  { to: '/policies/shipping', label: 'Shipping' },
  { to: '/policies/returns', label: 'Returns' },
  { to: '/policies/privacy', label: 'Privacy' },
  { to: '/policies/terms', label: 'Terms' },
]
