/**
 * Title and meta description of the main pages. Shared by each page's <Seo> and by the server,
 * which puts the same tags in the HTML before any JavaScript runs (server/agent/pageModel.js).
 * Plain module: Node imports it too.
 */
export const PAGE_META = {
  home: {
    title: 'Reclaimed glass, designed in Goa',
    description:
      'Welcome to the World where creativity meets Consciousness! Premium glassware, candles, kitchen pieces and jewellery made from reclaimed bottles by a women-led studio in Goa.',
  },
  shop: {
    title: 'Shop',
    description:
      'Glassware, candles, kitchen pieces and jewellery made from reclaimed bottles. Handcrafted by local artisans in Goa.',
  },
  story: {
    title: 'Our Story',
    description:
      'O.U.A.T. is a women-led studio in Goa founded by Atika Gaur. We collect bottles after their first life and reshape them by hand into glassware, candles and objects worth keeping.',
  },
  impact: {
    title: 'Our Impact',
    description:
      'Every O.U.A.T. piece starts as a discarded glass bottle. 6,000+ bottles rescued in Goa and upcycled by hand with a low-impact, women-led, cruelty-free process.',
  },
  b2b: {
    title: 'Gifting & B2B',
    description:
      'Sustainable corporate gifting: upcycled glass gift boxes for employee appreciation, client and partner gifting, festive occasions and brand promotions. Made in Goa.',
  },
  contact: {
    title: 'Contact',
    description: 'Questions about a piece, an order or a collaboration? Write to the O.U.A.T. studio in Goa.',
  },
}
