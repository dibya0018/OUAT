import Seo from '../components/Seo'
import Hero from '../components/home/Hero'
import BrandStatement from '../components/home/BrandStatement'
import CollectionsGrid from '../components/home/CollectionsGrid'
import FeaturedProducts from '../components/home/FeaturedProducts'
import InstagramGrid from '../components/home/InstagramGrid'
import { SITE } from '../lib/site'
import { PAGE_META } from '../lib/pageMeta'
import { homeJsonLd } from '../lib/structuredData'

export default function HomePage() {
  return (
    <>
      <Seo {...PAGE_META.home} path="/" jsonLd={homeJsonLd(SITE.url)} />
      <Hero />
      <BrandStatement />
      <FeaturedProducts />
      <CollectionsGrid />
      <InstagramGrid />
    </>
  )
}
