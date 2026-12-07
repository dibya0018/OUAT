/**
 * Razorpay Magic Checkout: "URL for get promotions" and "URL for apply promotions".
 * Razorpay calls these only from the Magic Checkout modal (one_click_checkout: true). The site's
 * own checkout applies coupons before it creates the Razorpay order, so these refuse a second
 * coupon on an order that already has one.
 *
 * Dashboard URLs:
 *   https://<your-domain>/api/razorpay/promotions          (get promotions)
 *   https://<your-domain>/api/razorpay/promotions/apply    (apply promotions)
 *
 * Razorpay's order_id here is the receipt we set on the Razorpay order, i.e. orders.order_number.
 * Discounts go back in paise. Failures are HTTP 400 with { failure_code, failure_reason }.
 *
 * .env (optional):
 *   RAZORPAY_PROMOTIONS_SECRET  the secret entered under "Enable Secret Key" for both coupon URLs;
 *                               when set, requests without a valid X-Razorpay-Signature are rejected
 */

import crypto from 'node:crypto'
import { Router } from 'express'
import { query } from '../config/db.js'
import { applyCoupon } from '../lib/checkoutOrders.js'

const router = Router()

function signatureValid(req) {
  const secret = process.env.RAZORPAY_PROMOTIONS_SECRET?.trim()
  if (!secret) return true
  const given = String(req.get('x-razorpay-signature') ?? '')
  if (!given || !req.rawBody) return false
  const expected = crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(given)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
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

function inr(rupees) {
  return `₹${Number(rupees).toLocaleString('en-IN')}`
}

function offLabel(c) {
  return c.discount_type === 'percent' ? `${Number(c.discount_value)}% off` : `${inr(c.discount_value)} off`
}

/** Same filter as GET /api/payments/offers: active, not expired, under max uses, shown on the site. */
async function listedCoupons() {
  return query(
    `SELECT code, discount_type, discount_value, expires_at FROM coupons
     WHERE is_active = 1 AND show_on_site = 1
       AND (expires_at IS NULL OR expires_at > NOW())
       AND (max_uses IS NULL OR use_count < max_uses)
     ORDER BY created_at DESC LIMIT 10`,
  )
}

/**
 * The site order behind Razorpay's order_id (our receipt), with the reason it cannot take a
 * Magic Checkout coupon, if any.
 */
async function orderFor(body) {
  const receipt = String(body?.order_id ?? '').trim()
  if (!receipt) return { order: null, problem: 'missing' }
  const rows = await query(
    `SELECT id, total, status, payment_method, razorpay_order_id, shipping_json
     FROM orders WHERE order_number = :num LIMIT 1`,
    { num: receipt },
  )
  const order = rows[0]
  if (!order) return { order: null, problem: 'unknown' }

  // Razorpay's own plugin also gets razorpay_order_id (without the "order_" prefix); when sent,
  // it must name this order's Razorpay order.
  const given = String(body?.razorpay_order_id ?? '').trim().replace(/^order_/, '')
  const stored = String(order.razorpay_order_id ?? '').replace(/^order_/, '')
  if (given && stored && given !== stored) return { order, problem: 'mismatch' }

  if (order.payment_method !== 'razorpay' || order.status !== 'payment_pending') {
    return { order, problem: 'closed' }
  }
  const siteCoupon = parseJson(order.shipping_json).couponCode
  if (siteCoupon) return { order, problem: 'has_coupon', siteCoupon }
  return { order, problem: null }
}

function fail(res, code, reason) {
  return res.status(400).json({ failure_code: code, failure_reason: reason })
}

router.post('/razorpay/promotions', async (req, res, next) => {
  try {
    if (!signatureValid(req)) {
      return res.status(401).json({ error: 'Invalid signature' })
    }
    const { problem } = await orderFor(req.body)
    // An order that already has a coupon (or is paid) cannot take another one.
    if (problem === 'mismatch' || problem === 'closed' || problem === 'has_coupon') {
      return res.json({ promotions: [] })
    }
    const coupons = await listedCoupons()
    res.json({
      promotions: coupons.map((c) => ({
        code: c.code,
        summary: `${offLabel(c)} on your order`,
        description: c.expires_at
          ? `${offLabel(c)} on your order. Valid till ${new Date(c.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}.`
          : `${offLabel(c)} on your order.`,
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.post('/razorpay/promotions/apply', async (req, res, next) => {
  try {
    if (!signatureValid(req)) {
      return res.status(401).json({ error: 'Invalid signature' })
    }
    const code = String(req.body?.code ?? '').trim()
    if (!code) return fail(res, 'INVALID_PROMOTION', 'Enter a coupon code')

    const { order, problem, siteCoupon } = await orderFor(req.body)
    if (problem === 'missing' || problem === 'unknown') {
      return fail(res, 'VALIDATION_ERROR', 'Order not found')
    }
    if (problem === 'mismatch') return fail(res, 'VALIDATION_ERROR', 'Razorpay order id does not match this order')
    if (problem === 'closed') return fail(res, 'REQUIREMENT_NOT_MET', 'This order is already paid or closed')
    if (problem === 'has_coupon') {
      return fail(
        res,
        'REQUIREMENT_NOT_MET',
        `Coupon ${siteCoupon} is already applied to this order. Only one coupon can be used per order.`,
      )
    }

    // Same rules as POST /api/payments/coupon/validate, on the order's item subtotal. With no site
    // coupon on the order, that subtotal is also the Razorpay order amount.
    const items = await query(
      'SELECT COALESCE(SUM(unit_price * quantity), 0) AS subtotal FROM order_items WHERE order_id = :id',
      { id: order.id },
    )
    const subtotal = Number(items[0]?.subtotal) || Number(order.total) || 0
    let coupon
    try {
      coupon = await applyCoupon(code, subtotal)
    } catch (err) {
      if (err.code === 'COUPON_INVALID') return fail(res, 'INVALID_PROMOTION', err.message)
      if (err.code === 'COUPON_EXPIRED' || err.code === 'COUPON_MAX_USES') {
        return fail(res, 'REQUIREMENT_NOT_MET', err.message)
      }
      throw err
    }
    const discountPaise = Math.round(coupon.discount * 100)
    if (discountPaise <= 0) return fail(res, 'REQUIREMENT_NOT_MET', 'This coupon gives no discount on this order')
    // Razorpay cannot take a ₹0 payment (the site places fully couponed orders as COD instead).
    if (discountPaise >= Math.round(Number(order.total) * 100)) {
      return fail(res, 'REQUIREMENT_NOT_MET', 'This coupon covers the whole order, so it cannot be used for an online payment')
    }

    // value is the discount itself, in paise; Razorpay applies it as-is whatever the value_type,
    // so it is always sent as a fixed amount.
    res.json({
      promotion: {
        reference_id: coupon.code,
        type: 'coupon',
        code: coupon.code,
        value: discountPaise,
        value_type: 'fixed_amount',
        description: `${coupon.code}: ${inr(discountPaise / 100)} off`,
      },
    })
  } catch (err) {
    next(err)
  }
})

export default router
