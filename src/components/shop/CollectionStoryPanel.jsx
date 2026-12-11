import { Link } from 'react-router-dom'

export default function CollectionStoryPanel({
  eyebrow,
  titleAccent, // optional green opening words of the title
  title,
  body,
  image,
  imageAlt,
  imagePosition,
  storyLink = '/about',
  reverse = false,
  textClass = 'bg-cream',
  /** Column split from lg up. */
  gridClass = 'lg:grid-cols-2',
  /** Size of the photo frame. */
  imageClass = 'min-h-[22rem] lg:min-h-[32rem]',
}) {
  const textBlock = (
    <div
      className={`flex items-center px-6 py-14 sm:px-10 md:py-16 lg:min-h-[32rem] lg:px-14 lg:py-16 xl:px-20 ${textClass}`}
    >
          <div className="w-full max-w-lg">
            {eyebrow && <p className="eyebrow mb-5 text-accent">{eyebrow}</p>}
            <h2
              id="collection-story"
              className="font-display text-3xl leading-snug text-ink md:text-4xl lg:text-[2.75rem] lg:leading-[1.15]"
            >
              {titleAccent && <span className="text-primary">{titleAccent} </span>}
              {title}
            </h2>
            {/* `body` is one paragraph, or a list of them. */}
            {[body].flat().filter(Boolean).map((paragraph, i) => (
              <p key={i} className={`${i ? 'mt-4' : 'mt-6'} text-base leading-relaxed text-ink-soft md:text-[1.05rem]`}>
                {paragraph}
              </p>
            ))}
            <Link to={storyLink} className="link-underline mt-8 inline-block text-sm text-primary">
              Read our story
            </Link>
          </div>
    </div>
  )

  const imageBlock = (
    <div className={`relative w-full ${imageClass}`}>
      <img
        src={image}
        alt={imageAlt}
        className={`absolute inset-0 h-full w-full object-cover ${imagePosition ?? 'object-[72%_center] lg:object-right'}`}
      />
    </div>
  )

  return (
    <section className="border-t border-line/40" aria-labelledby="collection-story">
      <div className={`grid grid-cols-1 lg:grid-rows-1 ${gridClass}`}>
        {reverse ? (
          <>
            {imageBlock}
            {textBlock}
          </>
        ) : (
          <>
            {textBlock}
            {imageBlock}
          </>
        )}
      </div>
    </section>
  )
}
