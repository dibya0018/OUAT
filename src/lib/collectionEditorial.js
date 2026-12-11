import glasswareHero from '../components/images/glassware-hero.webp'
import processReshaped from '../components/images/process-reshaped.webp'
import goaSunset from '../components/images/goa-sunset.webp'
import processReborn from '../components/images/process-reborn.webp'
import processRescued from '../components/images/process-rescued.webp'
import jewelleryStory from '../components/images/jewellery-story-sand.webp'
import jewelleryPendant from '../components/images/jewellery-pendant.webp'
import jewelleryEarrings from '../components/images/jewellery-earrings.webp'

/** @typedef {'accent'|'primary'} EditorialAccent */

/**
 * Editorial shop page content — mirrors the jewellery landing structure.
 * @type {Record<string, object>}
 */
export const COLLECTION_EDITORIAL = {
  glassware: {
    pageBg: '#f3ece0',
    bannerSlug: 'glassware',
    piecesId: 'collection-pieces',
    heroEyebrow: 'Drinking Glassware',
    hero: {
      accent: 'Once Upon a Time,',
      rest: 'I Was a Bottle',
      lede: 'Now I’m ready to raise a glass to new beginnings.\nEvery sip celebrates thoughtful design and the beauty of upcycling.',
      primary: 'Shop Now',
    },
    heroOnDark: false,
    heroPrimaryCta: { label: 'Discover the collection', href: '#collection-pieces' },
    heroSecondaryCta: { label: 'Our story', to: '/about' },
    primaryButtonClass:
      'whitespace-nowrap border-primary bg-white/40 px-8 text-primary backdrop-blur-[2px] hover:border-primary hover:bg-primary hover:text-cream',
    trust: {
      barClass: 'border-y border-primary/10 bg-[#fdfbf7]',
      iconBorder: 'border-primary/25 text-primary/90',
      items: [
        {
          icon: 'sparkle',
          title: 'Hand cut',
          text: 'Every edge ground and polished at our Goa bench.',
        },
        {
          icon: 'gift',
          title: 'Food-safe glass',
          text: 'Ready for everyday pours. No remelting, low energy.',
        },
        {
          icon: 'mail',
          title: 'Ships from Goa',
          text: 'Packed with care; 3 to 5 working days across India.',
        },
        {
          icon: 'sparkle',
          title: 'Second life',
          text: 'Each piece began as a bottle at a Goan table.',
        },
      ],
    },
    story: {
      titleAccent: 'Once upon a time,',
      title: 'it was just a bottle; now it tells a story.',
      image: processReshaped,
      imageAlt: 'Artisan reshaping reclaimed glass at the studio',
      imagePosition: 'object-center lg:object-right',
    },
    categories: {
      eyebrow: 'Shop by piece',
      title: 'Signature styles',
      accentClass: 'text-primary',
      cardBorder: 'border-primary/15 hover:border-primary/40',
      links: [
        {
          label: 'Tumbler sets',
          slug: 'tall-tumbler-set',
          blurb: 'Tall glasses for water, juice and the occasional gin.',
          imageSrc: glasswareHero,
          imageAlt: 'Tall reclaimed glass tumblers',
        },
        {
          label: 'Carafe',
          slug: 'carafe',
          blurb: 'Pour at the table, a bottle reborn as a centrepiece.',
          imageSrc: processReshaped,
          imageAlt: 'Reclaimed glass carafe',
        },
      ],
    },
    grid: {
      eyebrow: 'New & beloved',
      title: 'Our pieces',
      accentClass: 'text-primary',
      borderClass: 'border-primary/15',
    },
    newsletter: {
      id: 'glassware-newsletter',
      eyebrow: 'Stay close',
      title: 'Receive a little of Goa,',
      titleLine2: 'new glassware first.',
    },
  },
  candles: {
    pageBg: '#f3ece0',
    bannerSlug: 'candles',
    piecesId: 'collection-pieces',
    heroEyebrow: 'Candles',
    hero: {
      accent: 'Once Upon a Time,',
      rest: 'I Was a Beer Bottle',
      lede: 'Now I glow with a new purpose, bringing warmth and ambience to your home.',
      primary: 'Shop Now',
    },
    heroOnDark: true,
    heroPrimaryCta: { label: 'Discover the collection', href: '#collection-pieces' },
    heroSecondaryCta: { label: 'Our story', to: '/about' },
    primaryButtonClass:
      'whitespace-nowrap border-cream bg-cream/10 px-8 text-cream backdrop-blur-[2px] hover:border-cream hover:bg-cream hover:text-primary',
    secondaryButtonClass: 'justify-center text-cream/90 hover:text-cream sm:justify-start',
    trust: {
      barClass: 'border-y border-accent/15 bg-[#fdfbf7]',
      iconBorder: 'border-accent/25 text-accent/90',
      items: [
        {
          icon: 'sparkle',
          title: '100% soy wax',
          text: 'Clean burn with cotton wicks, poured by hand.',
        },
        {
          icon: 'gift',
          title: 'Keep the glass',
          text: 'When the wax is gone, the bottle stays on your shelf.',
        },
        {
          icon: 'mail',
          title: 'Ships from Goa',
          text: 'Gift-ready packaging; 3 to 5 working days.',
        },
        {
          icon: 'sparkle',
          title: 'Quiet scents',
          text: 'Cedar, sea salt & sage, or unscented.',
        },
      ],
    },
    story: {
      eyebrow: 'Evening ritual',
      title: 'Light poured into bottles that already hold memories.',
      body: 'Hand-poured into reclaimed amber beer bottles, our candles bring warmth to your space. Once the wax is gone, the glass finds a new purpose as a tumbler or pen stand.',
      image: processReborn,
      imageAlt: 'Finished candle in reclaimed glass on a warm surface',
      imagePosition: 'object-[55%_center] lg:object-right',
    },
    categories: {
      eyebrow: 'Shop by piece',
      title: 'Signature styles',
      accentClass: 'text-accent',
      cardBorder: 'border-accent/15 hover:border-accent/40',
      links: [
        {
          label: 'Amber soy',
          slug: 'amber-soy-candle',
          blurb: 'Warm cedar in deep amber glass.',
          imageSrc: processReborn,
          imageAlt: 'Amber soy candle in reclaimed glass',
        },
        {
          label: 'Candle trio',
          slug: 'candle-trio',
          blurb: 'Three scents, three tones. Our most-gifted set.',
          imageSrc: goaSunset,
          imageAlt: 'Golden hour, a mood for gifting candles',
        },
      ],
    },
    grid: {
      eyebrow: 'New & beloved',
      title: 'Our pieces',
      accentClass: 'text-accent',
      borderClass: 'border-accent/15',
    },
    newsletter: {
      id: 'candles-newsletter',
      eyebrow: 'Stay close',
      title: 'Good things, coming your way.',
      body: 'Be the first to discover new collections, thoughtful designs and little stories from Goa.',
    },
  },
  'kitchen-storage': {
    pageBg: '#f3ece0',
    bannerSlug: 'kitchen-storage',
    piecesId: 'collection-pieces',
    heroEyebrow: 'Kitchenware',
    hero: {
      accent: 'Once Upon a Time,',
      rest: 'I Was a Wine Bottle',
      lede: 'Now I sprout, sip and store, bringing a little more beauty and purpose to your everyday rituals.',
      primary: 'Shop Now',
    },
    heroOnDark: false,
    heroPrimaryCta: { label: 'Discover the collection', href: '#collection-pieces' },
    heroSecondaryCta: { label: 'B2B & gifting', to: '/gifting-b2b' },
    primaryButtonClass:
      'whitespace-nowrap border-accent bg-white/40 px-8 text-accent backdrop-blur-[2px] hover:border-accent hover:bg-accent hover:text-cream',
    trust: {
      barClass: 'border-y border-primary/10 bg-[#fdfbf7]',
      iconBorder: 'border-primary/25 text-primary/90',
      items: [
        {
          icon: 'sparkle',
          title: 'Pantry ready',
          text: 'Wide-mouth jars with snug cork lids.',
        },
        {
          icon: 'gift',
          title: 'Pour with ease',
          text: 'Oil and vinegar sets with stainless spouts.',
        },
        {
          icon: 'mail',
          title: 'Ships from Goa',
          text: 'Packed for shelves; 3 to 5 working days.',
        },
        {
          icon: 'sparkle',
          title: 'Shelf beautiful',
          text: 'Practical pieces that quietly elevate the kitchen.',
        },
      ],
    },
    story: {
      titleAccent: 'It’s not a Trend, it’s a Lifestyle!',
      title: 'Choose Consciously!',
      image: processRescued,
      imageAlt: 'Rescued bottles before reshaping into kitchen vessels',
      imagePosition: 'object-[65%_center] lg:object-right',
    },
    categories: {
      eyebrow: 'Shop by piece',
      title: 'Signature styles',
      accentClass: 'text-primary',
      cardBorder: 'border-primary/15 hover:border-primary/40',
      links: [
        {
          label: 'Storage jar',
          slug: 'storage-jar-cork-lid',
          blurb: 'Cork-lidded jar for dry goods and spices.',
          imageSrc: processRescued,
          imageAlt: 'Cork-lidded storage jar',
        },
        {
          label: 'Pourer set',
          slug: 'oil-vinegar-pourer-set',
          blurb: 'Matching pourers for oil, vinegar and dressings.',
          imageSrc: processReshaped,
          imageAlt: 'Glass oil and vinegar pourers',
        },
      ],
    },
    grid: {
      eyebrow: 'New & beloved',
      title: 'Our pieces',
      accentClass: 'text-primary',
      borderClass: 'border-primary/15',
    },
    newsletter: {
      id: 'kitchen-newsletter',
      eyebrow: 'Stay close',
      title: 'Receive a little of Goa,',
      titleLine2: 'new kitchen pieces first.',
    },
  },
  jewellery: {
    pageBg: '#f3ece0',
    bannerSlug: 'jewellery',
    piecesId: 'jewellery-pieces',
    heroEyebrow: 'Jewellery',
    hero: {
      // Set as a calligraphy wordmark, with `subtitle` in spaced serif under it.
      accent: 'Gin to',
      rest: 'Gems',
      subtitle: 'Upcycled Jewellery',
      lede: 'Once a bottle, now a piece of wearable art. Discover handcrafted earrings made from upcycled wine, gin, beer, champagne, whisky and perfume bottles. Each piece is thoughtfully transformed into a unique expression of creativity, where discarded glass finds a new purpose and a beautiful way to shine.',
      tagline: 'Wear the Change. Carry the Story.',
      primary: 'Shop Now',
    },
    heroOnDark: false,
    heroPrimaryCta: { label: 'Discover the collection', href: '#jewellery-pieces' },
    heroSecondaryCta: { label: 'Our story', to: '/about' },
    primaryButtonClass:
      'whitespace-nowrap border-accent bg-white/40 px-8 text-accent backdrop-blur-[2px] hover:border-accent hover:bg-accent hover:text-cream',
    trust: {
      barClass: 'border-y border-accent/10 bg-[#fdfbf7]',
      iconBorder: 'border-accent/25 text-accent/90',
      items: [
        {
          icon: 'sparkle',
          title: 'One of a kind',
          text: 'Every sea-glass fragment is unique, shaped by hand in Goa.',
        },
        {
          icon: 'gift',
          title: 'Gift-ready',
          text: 'Cotton pouch and recycled card, with a note if you wish.',
        },
        {
          icon: 'mail',
          title: 'Ships from Goa',
          text: 'Packed with care; delivery in 3 to 5 working days across India.',
        },
        {
          icon: 'sparkle',
          title: 'Women-led studio',
          text: 'Designed and finished by our team on the coast.',
        },
      ],
    },
    story: {
      eyebrow: 'The essence of Goa',
      titleAccent: 'Once upon a time, I was a bottle.',
      title: 'Today, I’m a jewel with a story.',
      body: [
        'I once held a drink, was part of a celebration and witnessed countless little moments. My journey didn’t end when I was empty. Carefully cut, shaped and hand-finished, I found a new life as a beautiful piece of wearable art, set in brass and made to be treasured.',
        'Every fragment has a past. Every jewel tells a new story. No two are ever alike.',
      ],
      image: jewelleryStory,
      imageAlt:
        'Upcycled glass earrings laid out on golden sand beside half-buried wine bottles: black, deep blue and grey-green drops, brass arches fringed with glass beads, and slim glass studs',
      // Wide screens crop top and bottom: 47% keeps all four drop pairs in frame.
      imagePosition: 'object-[center_47%]',
    },
    categories: {
      eyebrow: 'Shop by piece',
      title: 'Signature styles',
      accentClass: 'text-accent',
      cardBorder: 'border-accent/15 hover:border-accent/40',
      links: [
        {
          label: 'Pendants',
          slug: 'sea-glass-pendant',
          blurb: 'A single tumbled fragment on a fine brass chain.',
          imageSrc: jewelleryPendant,
          imageAlt: 'Olive sea-glass pendant on a brass chain',
        },
        {
          label: 'Earrings',
          slug: 'glass-drop-earrings',
          blurb: 'Matched pairs, light on the ear, matte sea glass.',
          imageSrc: jewelleryEarrings,
          imageAlt: 'Pair of olive sea-glass drop earrings',
        },
      ],
    },
    grid: {
      eyebrow: 'New & beloved',
      title: 'Our pieces',
      accentClass: 'text-accent',
      borderClass: 'border-accent/15',
    },
    newsletter: {
      id: 'jewellery-newsletter',
      eyebrow: 'Stay close',
      title: 'A little more Goa,',
      titleLine2: 'a little more O.U.A.T.',
      body: 'Be the first to discover new collections, fresh creations and stories of transformation.',
    },
  },
}

export function getCollectionEditorial(slug) {
  return COLLECTION_EDITORIAL[slug] ?? null
}
