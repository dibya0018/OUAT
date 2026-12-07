/**
 * Razorpay Magic Checkout orders.
 *
 * The site creates the order from the cart (items, gift note) at full price. Razorpay's Magic Checkout
 * window then collects the phone, address, coupon (/api/razorpay/promotions) and payment method:
 * online, or cash on delivery where /api/razorpay/shipping-info allows it.
 *
 * Once Razorpay has the order as paid (prepaid) or placed (COD), syncMagicCheckoutOrder copies the
 * customer, address, coupon, fees and final amount onto the site order and confirms it (stock, coupon
 * use, emails). It runs from the checkout window's handler and from the order.paid / order.placed
 * webhooks; whichever arrives first does the work and the other finds it done.
 *
 * Switch: Admin → Settings → Magic Checkout (admin_settings.magic_checkout_enabled = '1').
 */

import { query } from '../config/db.js'
import { siteUrl } from './appEnv.js'
import { logAdminActivity } from './adminLog.js'
import { queueOrderEmails } from './orderEmails.js'
import { deductOrderStock, emailHasAccount, insertOrderRecord, validateLineItems } from './checkoutOrders.js'
import { createRazorpayOrder, fetchRazorpayOrder, fetchRazorpayOrderPayments, getRazorpayCredentials } from './razorpay.js'

const FALLBACK_IMAGE = '/images/glassware-hero.png'

function fail(message, code) {
  const err = new Error(message)
  err.code = code
  return err
}

function parseJson(value) {
  if (value == null) return {}
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value) ?? {}
  } catch {
    return {}
  }
}

function plainText(value, max) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function absoluteUrl(src) {
  const s = String(src ?? '').trim()
  if (!s || s.startsWith('data:')) return ''
  if (/^https?:\/\//i.test(s)) return s
  return `${siteUrl()}${s.startsWith('/') ? '' : '/'}${s}`
}

/** Rupees from paise, rounded to whole rupees (orders.total is an INT). */
const rupees = (paise) => Math.round((Number(paise) || 0) / 100)

/** The 10 digits of an Indian mobile (as the site stores phones), otherwise the number as given. */
function phoneOf(contact) {
  const raw = String(contact ?? '').trim()
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  if (digits.length === 10) return digits
  return raw.slice(0, 64) || null
}

export async function magicCheckoutEnabled() {
  const rows = await query(
    `SELECT setting_value FROM admin_settings WHERE setting_key = 'magic_checkout_enabled' LIMIT 1`,
  )
  return rows[0]?.setting_value === '1'
}

export function isMagicOrder(order) {
  return Boolean(parseJson(order?.shipping_json).magicCheckout)
}

/** Razorpay line_items for the cart, prices in paise. */
async function lineItemsFor(lines) {
  const ids = [...new Set(lines.map((l) => l.productId))]
  const params = Object.fromEntries(ids.map((id, i) => [`p${i}`, id]))
  const list = ids.map((_, i) => `:p${i}`).join(', ')
  const products = await query(`SELECT id, slug, description FROM products WHERE id IN (${list})`, params)
  const images = await query(
    `SELECT product_id, image_src FROM product_images
     WHERE is_active = 1 AND product_id IN (${list}) ORDER BY sort_order, id`,
    params,
  )
  const productById = new Map(products.map((p) => [p.id, p]))
  const imageById = new Map()
  for (const img of images) {
    const url = absoluteUrl(img.image_src)
    if (url && !imageById.has(img.product_id)) imageById.set(img.product_id, url)
  }

  return lines.map((l) => {
    const product = productById.get(l.productId) ?? {}
    const paise = Math.round(Number(l.unitPrice) * 100)
    return {
      sku: String(l.productId).slice(0, 64),
      variant_id: (l.option ? `${l.productId}:${l.option}` : String(l.productId)).slice(0, 64),
      price: paise,
      offer_price: paise,
      quantity: l.qty,
      name: plainText(l.name, 250),
      description: plainText(product.description, 250) || plainText(l.name, 250),
      image_url: imageById.get(l.productId) || absoluteUrl(FALLBACK_IMAGE),
      ...(product.slug ? { product_url: `${siteUrl()}/product/${encodeURIComponent(product.slug)}` } : {}),
    }
  })
}

/**
 * Create the site order (awaiting payment, full price, no coupon) and its Razorpay Magic Checkout order.
 * payload: { items, giftNote?, customer?: { name, email, phone } } (customer only to prefill, when signed in)
 */
export async function createMagicCheckout(payload, userId) {
  if (!(await getRazorpayCredentials())) {
    throw fail('Online payments are not configured yet', 'RAZORPAY_NOT_CONFIGURED')
  }
  if (!(await magicCheckoutEnabled())) {
    throw fail('Magic Checkout is switched off', 'MAGIC_CHECKOUT_DISABLED')
  }

  const { lines, subtotal } = await validateLineItems(payload.items)
  const customer = {
    name: plainText(payload.customer?.name, 255),
    email: plainText(payload.customer?.email, 255),
    phone: phoneOf(payload.customer?.phone),
  }
  const giftNote = lines.some((l) => l.gift) ? String(payload.giftNote ?? '').trim().slice(0, 300) : ''

  const { orderId, orderNumber } = await insertOrderRecord({
    userId,
    customer,
    shipping: { giftNote, magicCheckout: true },
    lines,
    total: subtotal,
    paymentMethod: 'razorpay',
    status: 'payment_pending',
    couponCode: null,
  })

  const amountPaise = Math.round(subtotal * 100)
  const rz = await createRazorpayOrder({
    amountPaise,
    receipt: orderNumber,
    notes: { orderId: String(orderId) },
    extra: { line_items_total: amountPaise, line_items: await lineItemsFor(lines) },
  })
  await query('UPDATE orders SET razorpay_order_id = :rz WHERE id = :id', { rz: rz.id, id: orderId })

  return {
    orderId,
    orderNumber,
    total: subtotal,
    razorpay: { orderId: rz.id, amount: rz.amount, currency: rz.currency, keyId: rz.keyId },
  }
}

async function resultFor(order, extra = {}) {
  return {
    orderNumber: order.order_number,
    total: Number(order.total),
    status: order.status,
    paymentMethod: order.payment_method,
    email: order.customer_email || '',
    hasAccount: await emailHasAccount(order.customer_email),
    ...extra,
  }
}

/**
 * Bring a Magic Checkout order up to date with Razorpay. Until Razorpay has it as paid or placed this
 * changes nothing and returns { waiting: true }. Safe to call any number of times.
 */
export async function syncMagicCheckoutOrder({ orderId }) {
  const rows = await query('SELECT * FROM orders WHERE id = :id LIMIT 1', { id: Number(orderId) })
  const order = rows[0]
  if (!order) throw fail('Order not found', 'ORDER_NOT_FOUND')
  const shipping = parseJson(order.shipping_json)
  if (!shipping.magicCheckout || !order.razorpay_order_id) {
    throw fail('Not a Magic Checkout order', 'NOT_MAGIC_ORDER')
  }
  if (order.status !== 'payment_pending') return resultFor(order, { alreadyDone: true })

  const rz = await fetchRazorpayOrder(order.razorpay_order_id)
  const kind = rz.status === 'paid' ? 'prepaid' : rz.status === 'placed' ? 'cod' : null
  if (!kind) return resultFor(order, { waiting: true })

  const payments = await fetchRazorpayOrderPayments(order.razorpay_order_id)
  const payment =
    kind === 'prepaid'
      ? payments.find((p) => p.status === 'captured') ?? payments.find((p) => p.status === 'authorized')
      : payments.find((p) => p.method === 'cod')
  if (kind === 'prepaid' && !payment) return resultFor(order, { waiting: true })

  const details = rz.customer_details ?? {}
  const address = details.shipping_address ?? {}
  const promotions = (Array.isArray(rz.promotions) ? rz.promotions : []).map((p) => ({
    code: p.code ? String(p.code).slice(0, 64) : null,
    value: Number(p.value) || 0,
    type: p.type ?? null,
    referenceId: p.reference_id ?? null,
  }))
  const shippingFee = rupees(rz.shipping_fee)
  const codFee = kind === 'cod' ? rupees(rz.cod_fee) : 0
  // What the customer paid, or (COD) has to pay on delivery: Razorpay's figure is the one that counts.
  const total =
    kind === 'prepaid'
      ? rupees(Number(rz.amount_paid) || payment.amount)
      : rupees(Number(payment?.amount) || Number(rz.amount_due) || rz.amount)
  const couponCode = promotions.find((p) => p.code)?.code ?? null

  const nextShipping = {
    ...shipping,
    line1: plainText(address.line1, 250),
    line2: plainText(address.line2, 250),
    city: plainText(address.city, 100),
    state: plainText(address.state, 100),
    pincode: plainText(address.zipcode, 12),
    country: plainText(address.country || 'in', 8).toUpperCase(),
    couponCode,
    shippingFee,
    codFee,
    razorpay: { status: rz.status, method: kind, paymentId: payment?.id ?? null, promotions },
  }

  // Only one caller (handler or webhook) gets to confirm the order.
  const claimed = await query(
    `UPDATE orders SET
       status = :status, payment_method = :method, razorpay_payment_id = :paymentId,
       customer_name = :name, customer_email = :email, customer_phone = :phone,
       total = :total, shipping_json = :shipping
     WHERE id = :id AND status = 'payment_pending'`,
    {
      id: order.id,
      status: kind === 'prepaid' ? 'completed' : 'pending',
      method: kind === 'prepaid' ? 'razorpay' : 'cod',
      paymentId: kind === 'prepaid' ? payment.id : null,
      name: plainText(address.name, 255) || order.customer_name || '',
      email: plainText(details.email, 255) || order.customer_email || '',
      phone: phoneOf(details.contact || address.contact) || order.customer_phone || null,
      total,
      shipping: JSON.stringify(nextShipping),
    },
  )
  const [fresh] = await query('SELECT * FROM orders WHERE id = :id LIMIT 1', { id: order.id })
  if (!claimed.affectedRows) return resultFor(fresh, { alreadyDone: true })

  const subtotalRows = await query(
    'SELECT COALESCE(SUM(unit_price * quantity), 0) AS subtotal FROM order_items WHERE order_id = :id',
    { id: order.id },
  )
  const expected =
    Number(subtotalRows[0]?.subtotal) - rupees(promotions.reduce((s, p) => s + p.value, 0)) + shippingFee + codFee
  if (Math.abs(expected - total) > 1) {
    console.warn(
      `[magic-checkout] order ${order.order_number}: Razorpay amount ₹${total} differs from items - coupon + fees = ₹${expected}`,
    )
  }

  await deductOrderStock(order.id)
  if (couponCode) {
    await query('UPDATE coupons SET use_count = use_count + 1 WHERE UPPER(code) = UPPER(:code)', { code: couponCode })
  }
  queueOrderEmails(order.id)
  await logAdminActivity(
    kind === 'cod'
      ? `COD order placed via Magic Checkout — order ${order.order_number} (₹${total})`
      : `Payment confirmed via Magic Checkout — order ${order.order_number} (₹${total})`,
    null,
  )
  return resultFor(fresh)
}
