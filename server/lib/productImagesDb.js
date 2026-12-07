import { callProcedure, query } from '../config/db.js'

/** Load active images for many products; returns Map productId -> [{ src, alt, tone }] */
export async function imagesByProductIds(productIds) {
  const map = new Map()
  if (!productIds.length) return map

  const idList = productIds.join(',')
  const rows = await callProcedure('sp_product_images_by_product_ids', { p_id_list: idList })

  for (const row of rows) {
    if (!map.has(row.product_id)) map.set(row.product_id, [])
    map.get(row.product_id).push({
      src: row.image_src,
      alt: row.alt_text,
      tone: row.tone || 'sand',
    })
  }
  return map
}

/**
 * Mark a product as changed (products.updated_at, the sitemap's lastmod for its page) when its photos
 * change, which doesn't touch the products row itself. Does nothing until npm run db:migrate has
 * added the column.
 */
async function touchProduct(productId) {
  try {
    await query('UPDATE products SET updated_at = CURRENT_TIMESTAMP WHERE id = :id', { id: productId })
  } catch (err) {
    if (err.code !== 'ER_BAD_FIELD_ERROR') console.warn('[images] could not mark product as changed:', err.message)
  }
}

const sameImages = (a, b) =>
  a.length === b.length && a.every((x, i) => x.src === b[i].src && x.alt === b[i].alt && x.tone === b[i].tone)

/** Set a product's photos, in order. The admin's product save sends them every time: unchanged, nothing is written. */
export async function replaceProductImages(productId, images) {
  const next = images
    .filter((img) => img?.src)
    .map((img) => ({ src: img.src, alt: img.alt ?? '', tone: img.tone || 'sand' }))
  const current = (await imagesByProductIds([productId])).get(productId) ?? []
  if (sameImages(current, next)) return

  await callProcedure('sp_product_images_delete_for_product', { p_product_id: productId })
  for (let i = 0; i < next.length; i++) {
    await callProcedure('sp_product_image_insert', {
      p_product_id: productId,
      p_sort_order: i,
      p_image_src: next[i].src,
      p_alt_text: next[i].alt,
      p_tone: next[i].tone,
    })
  }
  await touchProduct(productId)
}

export async function appendProductImage(productId, image) {
  const map = await imagesByProductIds([productId])
  const current = map.get(productId) ?? []
  await replaceProductImages(productId, [...current, image])
}

/** Move image at sortOrder to cover (sort 0). Pass full list + new image when inserting cover in one step. */
export async function setCoverImage(productId, sortOrderOrImages) {
  if (Array.isArray(sortOrderOrImages)) {
    await replaceProductImages(productId, sortOrderOrImages)
    return
  }
  const sortOrder = sortOrderOrImages
  const map = await imagesByProductIds([productId])
  const current = map.get(productId) ?? []
  if (sortOrder < 0 || sortOrder >= current.length) return
  const img = current[sortOrder]
  const next = [img, ...current.filter((_, i) => i !== sortOrder)]
  await replaceProductImages(productId, next)
}

/**
 * Remove the photo at position `sortOrder` (0 = cover) and close the gap.
 * Deletes that one row and renumbers the rest, instead of deleting every photo and re-inserting
 * the others, so a failure part-way can never wipe a product's whole gallery.
 */
export async function deleteProductImageAt(productId, sortOrder) {
  const rows = await query(
    `SELECT id, image_src, alt_text, tone FROM product_images
     WHERE product_id = :pid AND is_active = 1
     ORDER BY sort_order ASC, id ASC`,
    { pid: productId },
  )
  if (sortOrder < 0 || sortOrder >= rows.length) return null
  const target = rows[sortOrder]
  await query('DELETE FROM product_images WHERE id = :id AND product_id = :pid', { id: target.id, pid: productId })
  const rest = rows.filter((r) => r.id !== target.id)
  for (let i = 0; i < rest.length; i++) {
    await query('UPDATE product_images SET sort_order = :i WHERE id = :id', { i, id: rest[i].id })
  }
  await touchProduct(productId)
  return { src: target.image_src, alt: target.alt_text, tone: target.tone || 'sand' }
}
