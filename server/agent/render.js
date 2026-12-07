/**
 * Turns a page from pageModel.js into
 *   - HTML: the built index.html with the page's head tags and a plain copy of its content inside
 *     #root. React replaces that copy when it starts (createRoot clears the container), and
 *     index.css hides it meanwhile in browsers that run scripts, so visitors see no flash.
 *     Head tags carry data-rh; once React renders its own, src/components/Seo.jsx removes these.
 *   - Markdown: the same content for agents that ask for it.
 */
import { BRAND, NAV_LINKS, POLICY_LINKS } from '../../src/lib/brand.js'

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])
/** JSON that is safe inside <script>: no "</script>" or "<!--" can appear. */
const scriptJson = (data) => JSON.stringify(data).replace(/</g, '\\u003c')

const BUSINESS_NAME = `${BRAND.name} ${BRAND.longName}`
/** Footer label for a policy link: 'Shipping policy', 'Terms of service'. */
const policyLabel = (l) => (l.label === 'Terms' ? 'Terms of service' : `${l.label} policy`)

/** URL of a page's Markdown version: /shop → /shop.md, / → /index.md. */
export const markdownPath = (path) => (path === '/' ? '/index.md' : `${path}.md`)

/** Sections that have something in them (page builders use `cond && section`). */
const filledSections = (page) =>
  (page.sections ?? []).filter((s) => s && ((s.text ?? []).filter(Boolean).length || (s.items ?? []).filter(Boolean).length))

/* ---------- HTML ---------- */

function headTags(page, siteUrl) {
  const url = `${siteUrl}${page.path}`
  const tag = (html) => html.replace(/>$/, ' data-rh="true">')
  const meta = (attr, key, content) => tag(`<meta ${attr}="${key}" content="${esc(content)}">`)
  const tags = [
    `<title data-rh="true">${esc(page.title)}</title>`,
    meta('name', 'description', page.description),
    tag(`<link rel="canonical" href="${esc(url)}">`),
    tag(`<link rel="alternate" type="text/markdown" href="${esc(markdownPath(page.path))}">`),
    page.noIndex && meta('name', 'robots', 'noindex,nofollow'),
    meta('property', 'og:site_name', BRAND.name),
    meta('property', 'og:type', page.type ?? 'website'),
    meta('property', 'og:title', page.title),
    meta('property', 'og:description', page.description),
    meta('property', 'og:url', url),
    page.image && meta('property', 'og:image', page.image),
    // X/Twitter reads og:title, og:description and og:image when its own tags are missing.
    meta('name', 'twitter:card', page.image ? 'summary_large_image' : 'summary'),
    page.jsonLd && `<script type="application/ld+json" data-rh="true">${scriptJson(page.jsonLd)}</script>`,
  ]
  return tags.filter(Boolean).join('\n    ')
}

const link = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`

function itemHtml(item) {
  const label = item.href ? link(item.href, item.label) : esc(item.label)
  return `<li>${label}${item.note ? ` – ${esc(item.note)}` : ''}</li>`
}

function sectionHtml(section) {
  const text = (section.text ?? []).filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join('')
  const items = (section.items ?? []).filter(Boolean)
  return `<section><h2>${esc(section.heading)}</h2>${text}${items.length ? `<ul>${items.map(itemHtml).join('')}</ul>` : ''}</section>`
}

function contentHtml(page) {
  const nav = NAV_LINKS.map((l) => link(l.to, l.label)).join(' · ')
  const intro = (page.intro ?? []).filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join('')
  const contact = [
    link(`mailto:${BRAND.email}`, BRAND.email),
    link(BRAND.phoneHref, BRAND.phone),
    link(BRAND.instagramUrl, `Instagram @${BRAND.instagramHandle}`),
    esc(BRAND.location),
  ].join(' · ')
  const company = [
    link('/story', 'About us'),
    link('/contact', 'Contact'),
    ...POLICY_LINKS.map((l) => link(l.to, policyLabel(l))),
  ].join(' · ')
  return [
    `<div id="ssr">`,
    `<header><nav aria-label="Main">${link('/', BUSINESS_NAME)} | ${nav}</nav></header>`,
    `<main><h1>${esc(page.h1)}</h1>${intro}${filledSections(page).map(sectionHtml).join('')}</main>`,
    `<footer><p>${contact}</p><nav aria-label="Company">${company}</nav><p>© ${new Date().getFullYear()} ${esc(BUSINESS_NAME)}</p></footer>`,
    `</div>`,
  ].join('')
}

/** The default title/description block in index.html, between <!--seo …--> and <!--/seo-->. */
const SEO_BLOCK = /<!--seo\b[\s\S]*?<!--\/seo-->/
const EMPTY_ROOT = '<div id="root"></div>'

function withHead(shell, head) {
  if (SEO_BLOCK.test(shell)) return shell.replace(SEO_BLOCK, () => head)
  // Older build without the markers: drop its title and description, then add ours.
  return shell
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta\s+name="description"[\s\S]*?>/, '')
    .replace('</head>', () => `${head}\n  </head>`)
}

/** HTML for a resolved page (see resolvePage). */
export function renderHtml(shell, resolved, siteUrl) {
  if (resolved.appOnly) {
    return shell.replace('</head>', '  <meta name="robots" content="noindex,nofollow">\n  </head>')
  }
  const { page } = resolved
  return withHead(shell, headTags(page, siteUrl)).replace(EMPTY_ROOT, () => `<div id="root">${contentHtml(page)}</div>`)
}

/* ---------- Markdown ---------- */

const mdText = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const mdLabel = (s) => mdText(s).replace(/([[\]])/g, '\\$1')
const absolute = (siteUrl, href) => (/^(https?:|mailto:|tel:)/i.test(href) ? href : `${siteUrl}${href}`)

function mdItem(siteUrl, item) {
  const label = item.href ? `[${mdLabel(item.label)}](${absolute(siteUrl, item.href)})` : mdText(item.label)
  return `- ${label}${item.note ? `: ${mdText(item.note)}` : ''}`
}

/** Markdown for a page (agents that send Accept: text/markdown, or request /page.md). */
export function renderMarkdown(page, siteUrl) {
  const out = [`# ${mdText(page.h1)}`, '']
  if (page.description) out.push(`> ${mdText(page.description)}`, '')
  for (const p of (page.intro ?? []).filter(Boolean)) {
    if (mdText(p) !== mdText(page.description)) out.push(mdText(p), '')
  }
  if (page.images?.length) out.push(...page.images.slice(0, 3).map((src, i) => `![${mdLabel(page.h1)} photo ${i + 1}](${src})`), '')
  for (const section of filledSections(page)) {
    out.push(`## ${mdText(section.heading)}`, '')
    for (const t of (section.text ?? []).filter(Boolean)) out.push(mdText(t), '')
    const items = (section.items ?? []).filter(Boolean)
    if (items.length) out.push(...items.map((item) => mdItem(siteUrl, item)), '')
  }
  out.push(
    '## Contact',
    '',
    `- Email: [${BRAND.email}](mailto:${BRAND.email})`,
    `- Phone: [${BRAND.phone}](${BRAND.phoneHref})`,
    `- Instagram: [@${BRAND.instagramHandle}](${BRAND.instagramUrl})`,
    `- Studio: ${BRAND.location}`,
    '',
    '## More',
    '',
    ...[...NAV_LINKS, ...POLICY_LINKS.map((l) => ({ ...l, label: policyLabel(l) }))].map(
      (l) => `- [${mdLabel(l.label)}](${absolute(siteUrl, l.to)})`,
    ),
    '',
  )
  return out.join('\n')
}
