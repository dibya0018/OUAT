import Container from '../../ui/Container'
import ProductGrid from '../../product/ProductGrid'
import Button from '../../ui/Button'
import CollectionNewsletterBand from '../CollectionNewsletterBand'
import CollectionStoryPanel from '../CollectionStoryPanel'
import CollectionSortControl from './CollectionSortControl'
import JewelleryComingSoon from './JewelleryComingSoon'
import JewelleryHeroSlides from './JewelleryHeroSlides'
import { Crumbs, PieceCount } from './parts'
import { useCollectionPage } from './useCollectionPage'
import { HEADER_PAD } from '../../../lib/collectionUi'
import { collectionLabel } from '../../../lib/collections'
import { cx } from '../../../lib/format'
import heroImage from '../../images/jewellery-glass-garden.webp'

/** Set to true to close the collection again behind the frosted "Coming soon" pane. */
const COMING_SOON = false

/** The hero slideshow opens on this photo, then moves through each piece's main photo. */
const HERO_OPENING = {
  src: heroImage,
  alt: 'The Glass Garden earrings, brass arches fringed with blue and green glass beads, hanging from a budding orchid stem',
  position: 'object-[50%_45%]',
}

/** Jewellery — laid out like Glassware: split hero (copy left, photograph right), the pieces, story, newsletter. */
export default function JewelleryEditorialLayout({ collection, products, loading, collectionSlug }) {
  const { editorial, sort, setSort, sortOptions, heroAccent, heroRest, description } = useCollectionPage(
    collectionSlug,
    collection,
  )
  if (!editorial) return null

  const { story, newsletter } = editorial
  const list = products ?? []

  return (
    <div className="relative overflow-x-clip bg-white">
      {COMING_SOON && <JewelleryComingSoon />}
      {/* While the collection is closed, the layout below is only a blurred backdrop. */}
      <div inert={COMING_SOON} aria-hidden={COMING_SOON || undefined}>
        {/* Hero: copy left, a slideshow of the pieces right. On phones and tablets the slideshow comes first. */}
        <section className={cx('bg-cream', HEADER_PAD)}>
          <div className="grid grid-cols-1 lg:grid-cols-2">
            <div className="flex items-center px-4 py-10 sm:px-6 md:px-10 md:py-14 lg:py-24 xl:pl-[max(2.5rem,calc((100vw-80rem)/2+2.5rem))]">
              <div className="w-full max-w-xl">
                <Crumbs name={collectionLabel('jewellery')} />
                {/* A wordmark: "Gin to Gems" in calligraphy, the subtitle centred below. */}
                <h1 className="mt-6 inline-flex flex-col items-center">
                  <span className="font-script text-[4rem] leading-[1.15] font-normal tracking-normal whitespace-nowrap text-ink sm:text-[5rem] lg:text-[6.25rem]">
                    {heroAccent} {heroRest}
                  </span>
                  {editorial.hero.subtitle && (
                    <span className="-mt-1 block pl-[0.22em] font-classic text-xl font-medium tracking-[0.22em] text-ink-soft sm:text-2xl lg:text-[1.75rem]">
                      {editorial.hero.subtitle}
                    </span>
                  )}
                </h1>
                <p className="mt-6 max-w-xl text-balance text-ink-soft">{description}</p>
                <div className="mt-8">
                  <Button href={`#${editorial.piecesId}`}>{editorial.hero.primary}</Button>
                </div>
                {editorial.hero.tagline && (
                  <p className="mt-10 border-t border-line pt-6 font-display text-xl text-primary sm:text-2xl lg:mt-12">
                    {editorial.hero.tagline}
                  </p>
                )}
              </div>
            </div>
            <JewelleryHeroSlides
              products={list}
              opening={HERO_OPENING}
              // Portrait on phones, so each 4:5 product photo shows whole; beside the copy from lg up.
              className="order-first aspect-[4/5] sm:aspect-[4/3] lg:order-none lg:aspect-auto lg:min-h-[38rem]"
            />
          </div>
        </section>

        {/* The pieces */}
        <section id={editorial.piecesId} className="scroll-mt-24 py-12 md:py-16" aria-label="Jewellery pieces">
          <Container>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
              <PieceCount count={list.length} loading={loading} className="text-ink-soft" />
              <CollectionSortControl
                id={`${collectionSlug}-sort`}
                sort={sort}
                onSortChange={setSort}
                sortOptions={sortOptions}
              />
            </div>
            <ProductGrid products={list} loading={loading} columns={4} className="mt-10 md:mt-12" />
          </Container>
        </section>

        {/* From lg up the photo fills the right half; the panel is only as tall as the copy needs or
            min(45vw, 47rem), so it stays under ~760px on wide screens (the photo crops to fit). Below lg it
            keeps the photo's own 11:10 shape. */}
        <CollectionStoryPanel
          {...story}
          textClass="bg-[#f7f4eb] lg:justify-center"
          gridClass="lg:grid-cols-2"
          imageClass="aspect-[11/10] lg:aspect-auto lg:min-h-[min(45vw,47rem)] lg:self-stretch"
        />

        <CollectionNewsletterBand {...newsletter} />
      </div>
    </div>
  )
}
