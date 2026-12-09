/**
 * Create a product, or update it, from a JSON file in server/data/new-products/.
 *   node server/scripts/add-product.js server/data/new-products/the-glass-garden.json          # preview only
 *   node server/scripts/add-product.js server/data/new-products/the-glass-garden.json --apply  # write to the DB
 *   add --hidden to save it off sale whatever the file says, e.g. until its photos are deployed
 *
 * Photos are listed by file name and must be in server/uploads-seed/products/<id>/: every deploy copies
 * that folder into the live upload folder (and serves it as a fallback), so they load at
 * /uploads/products/<id>/<file> once the commit holding them is deployed.
 *
 * Running it again for a product that exists updates its copy, price, flags and photos but keeps its
 * stock count and launch date, which the shop and the admin change after launch.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { callProcedure, query } from '../config/db.js'
import { replaceProductImages } from '../lib/productImagesDb.js'

// Same folder as UPLOAD_SEED_ROOT in lib/productImageUpload.js, which also creates and fills the upload folder on import.
const UPLOAD_SEED_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../uploads-seed')

const args = process.argv.slice(2)
const file = args.find((arg) => !arg.startsWith('--'))
if (!file) {
  console.error('Usage: node server/scripts/add-product.js <product.json> [--apply] [--hidden]')
  process.exit(1)
}
const apply = args.includes('--apply')
const hidden = args.includes('--hidden')
const p = JSON.parse(fs.readFileSync(file, 'utf8'))

for (const key of ['id', 'slug', 'collection', 'name', 'price']) {
  if (p[key] == null || p[key] === '') {
    console.error(`${file}: "${key}" is required.`)
    process.exit(1)
  }
}

const missingPhotos = (p.images ?? []).filter((img) => !fs.existsSync(path.join(UPLOAD_SEED_ROOT, 'products', p.id, img.file)))
if (missingPhotos.length) {
  console.error(`Not in server/uploads-seed/products/${p.id}/: ${missingPhotos.map((img) => img.file).join(', ')}`)
  process.exit(1)
}
const images = (p.images ?? []).map((img, i) => ({
  src: `/uploads/products/${p.id}/${img.file}`,
  alt: img.alt ?? p.name,
  tone: ['sand', 'olive', 'deep'][i % 3],
}))

const [existing] = await query('SELECT * FROM products WHERE id = :id', { id: p.id })
const [slugOwner] = await query('SELECT id FROM products WHERE slug = :slug AND id <> :id', { slug: p.slug, id: p.id })
if (slugOwner) {
  console.error(`The slug "${p.slug}" already belongs to ${slugOwner.id}.`)
  process.exit(1)
}
const [collection] = await query('SELECT slug FROM collections WHERE slug = :slug', { slug: p.collection })
if (!collection) {
  console.error(`No collection "${p.collection}".`)
  process.exit(1)
}

const toDate = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10))
const params = {
  p_id: p.id,
  p_slug: p.slug,
  p_collection_slug: p.collection,
  p_name: p.name,
  p_price: Number(p.price),
  p_available_quantity: existing ? existing.available_quantity : Number(p.stock ?? 0),
  p_is_active: p.active && !hidden ? 1 : 0,
  p_is_new: p.isNew ? 1 : 0,
  p_featured: p.featured ? 1 : 0,
  p_created_at: existing ? toDate(existing.created_at) : new Date().toISOString().slice(0, 10),
  p_origin: p.origin ?? '',
  p_colour: p.colour ?? '',
  p_short_story: p.shortStory ?? '',
  p_description: p.description ?? '',
  p_details_json: JSON.stringify(p.details ?? {}),
}

console.log(`${existing ? 'Update' : 'Create'} ${p.id}: ${p.name}`)
console.log(`  page:       /product/${p.slug} (${p.collection})`)
console.log(`  price:      ₹${params.p_price}`)
console.log(`  stock:      ${params.p_available_quantity}${existing ? ' (kept)' : ''}`)
console.log(`  on sale:    ${params.p_is_active ? 'yes' : 'no, hidden from the shop'}`)
console.log(`  tabs:       ${(p.details?.sections ?? []).map((s) => s.title).join(', ') || '(default tabs)'}`)
console.log(`  photos:     ${images.map((img) => img.src).join('\n              ')}`)

if (!apply) {
  console.log('\nPreview only. Re-run with --apply to save.')
  process.exit(0)
}

await callProcedure('sp_product_upsert', params)
// Older installs of the upsert procedure do not update these two on an existing product.
await query('UPDATE products SET slug = :slug, collection_slug = :collection WHERE id = :id', {
  slug: p.slug,
  collection: p.collection,
  id: p.id,
})
await replaceProductImages(p.id, images)
console.log('\nSaved.')
process.exit(0)
