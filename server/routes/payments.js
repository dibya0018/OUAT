import { Router } from 'express'
import { query } from '../config/db.js'
import {
  applyCoupon,
  completeRazorpayPayment,
  createCodOrder,
  createRazorpayCheckout,
  validateLineItems,
} from '../lib/checkoutOrders.js'
import { logAdminActivity } from '../lib/adminLog.js'
import { createMagicCheckout, isMagicOrder, syncMagicCheckoutOrder } from '../lib/magicCheckoutOrders.js'
import { verifyRazorpayWebhookSignature } from '../lib/razorpay.js'

const router = Router()

/** Public checkout config (no secrets). */
router.get('/payments/config', async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT setting_key, setting_value FROM admin_settings
       WHERE setting_key IN ('cod_enabled', 'razorpay_key_id', 'magic_checkout_enabled')`,
    )
    const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value ?? '']))
    const keyId = map.razorpay_key_id || process.env.RAZORPAY_KEY_ID || ''
    res.json({
      ok: true,
      codEnabled: map.cod_enabled !== '0',
      razorpayKeyId: keyId,
      razorpayEnabled: Boolean(keyId),
      // Razorpay Magic Checkout collects address, coupon and payment (incl. COD) in its own window.
      magicCheckout: Boolean(keyId) && map.magic_checkout_enabled === '1',
    })
  } catch (err) {
    next(err)
  }
})

/** Coupons marked "Show on website" in the admin, shown as offers on product pages. */
router.get('/payments/offers', async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT code, discount_type, discount_value, expires_at FROM coupons
       WHERE is_active = 1 AND show_on_site = 1
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (max_uses IS NULL OR use_count < max_uses)
       ORDER BY created_at DESC LIMIT 10`,
    )
    res.json({
      ok: true,
      offers: rows.map((r) => ({
        code: r.code,
        discountType: r.discount_type,
        discountValue: r.discount_value,
        expiresAt: r.expires_at,
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.post('/payments/coupon/validate', async (req, res, next) => {
  try {
    const { code, items } = req.body ?? {}
    const { subtotal } = await validateLineItems(items)
    const result = await applyCoupon(code, subtotal)
    res.json({
      ok: true,
      code: result.code,
      discount: result.discount,
      subtotal,
      total: result.total,
    })
  } catch (err) {
    if (err.code?.startsWith('COUPON_') || err.code === 'EMPTY_CART') {
      return res.status(400).json({ ok: false, error: err.message })
    }
    if (err.code === 'PRODUCT_UNAVAILABLE') {
      return res.status(409).json({ ok: false, error: err.message })
    }
    next(err)
  }
})

router.post('/payments/checkout/cod', async (req, res, next) => {
  try {
    const userId = req.user?.userId ?? null
    const result = await createCodOrder(req.body ?? {}, userId)
    res.json({ ok: true, ...result })
  } catch (err) {
    if (err.code === 'COD_DISABLED' || err.code === 'EMPTY_CART' || err.code?.startsWith('COUPON_')) {
      return res.status(400).json({ ok: false, error: err.message })
    }
    if (err.code === 'PRODUCT_UNAVAILABLE') {
      return res.status(409).json({ ok: false, error: err.message })
    }
    next(err)
  }
})

router.post('/payments/checkout/razorpay', async (req, res, next) => {
  try {
    const userId = req.user?.userId ?? null
    const result = await createRazorpayCheckout(req.body ?? {}, userId)
    res.json({ ok: true, ...result })
  } catch (err) {
    if (err.code === 'RAZORPAY_NOT_CONFIGURED') {
      return res.status(503).json({ ok: false, error: err.message })
    }
    if (err.code === 'EMPTY_CART' || err.code?.startsWith('COUPON_')) {
      return res.status(400).json({ ok: false, error: err.message })
    }
    if (err.code === 'PRODUCT_UNAVAILABLE') {
      return res.status(409).json({ ok: false, error: err.message })
    }
    next(err)
  }
})

router.post('/payments/razorpay/verify', async (req, res, next) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, signature } = req.body ?? {}
    if (!orderId || !razorpayOrderId || !razorpayPaymentId || !signature) {
      return res.status(400).json({ ok: false, error: 'Missing payment fields' })
    }
    const result = await completeRazorpayPayment({
      orderId,
      razorpayOrderId,
      razorpayPaymentId,
      signature,
    })
    if (!result.alreadyPaid) {
      await logAdminActivity(
        `Payment confirmed — order ${result.orderNumber} (₹${result.total})`,
        null,
      )
    }
    res.json({ ok: true, ...result })
  } catch (err) {
    if (
      err.code === 'PAYMENT_INVALID' ||
      err.code === 'ORDER_NOT_FOUND' ||
      err.code === 'ORDER_MISMATCH' ||
      err.code === 'MAGIC_ORDER'
    ) {
      return res.status(400).json({ ok: false, error: err.message })
    }
    next(err)
  }
})

/** Magic Checkout: create the order from the cart and open Razorpay's window with the returned ids. */
router.post('/payments/checkout/magic', async (req, res, next) => {
  try {
    const userId = req.user?.userId ?? null
    const result = await createMagicCheckout(req.body ?? {}, userId)
    res.json({ ok: true, ...result })
  } catch (err) {
    if (err.code === 'RAZORPAY_NOT_CONFIGURED' || err.code === 'MAGIC_CHECKOUT_DISABLED') {
      return res.status(503).json({ ok: false, error: err.message, code: err.code })
    }
    if (err.code === 'EMPTY_CART') return res.status(400).json({ ok: false, error: err.message })
    if (err.code === 'PRODUCT_UNAVAILABLE') return res.status(409).json({ ok: false, error: err.message })
    next(err)
  }
})

/**
 * Magic Checkout: called when Razorpay's window reports success (or closes). Reads the order back from
 * Razorpay and, if it is paid or placed (COD), confirms it on the site. The Razorpay order id must match,
 * so only the shopper who opened the window can ask about it.
 */
router.post('/payments/razorpay/magic/confirm', async (req, res, next) => {
  try {
    const orderId = Number(req.body?.orderId)
    const razorpayOrderId = String(req.body?.razorpayOrderId ?? '')
    if (!orderId || !razorpayOrderId) {
      return res.status(400).json({ ok: false, error: 'Missing order fields' })
    }
    const rows = await query('SELECT razorpay_order_id FROM orders WHERE id = :id LIMIT 1', { id: orderId })
    if (!rows[0] || rows[0].razorpay_order_id !== razorpayOrderId) {
      return res.status(400).json({ ok: false, error: 'Order not found' })
    }
    const result = await syncMagicCheckoutOrder({ orderId })
    res.json({ ok: true, ...result })
  } catch (err) {
    if (err.code === 'NOT_MAGIC_ORDER' || err.code === 'ORDER_NOT_FOUND') {
      return res.status(400).json({ ok: false, error: err.message })
    }
    if (err.code === 'RAZORPAY_API_ERROR') {
      return res.status(502).json({ ok: false, error: 'Could not reach Razorpay. Please try again.' })
    }
    next(err)
  }
})

/**
 * Razorpay webhook (Dashboard → Accounts & Settings → Webhooks, events order.paid and order.placed).
 * Confirms Magic Checkout orders even when the shopper's browser never reports back, e.g. COD.
 * Needs RAZORPAY_WEBHOOK_SECRET, the secret set on the webhook in the dashboard.
 */
router.post('/payments/razorpay/webhook', async (req, res, next) => {
  try {
    if (!verifyRazorpayWebhookSignature(req.rawBody, req.get('x-razorpay-signature'))) {
      return res.status(401).json({ ok: false, error: 'Invalid signature' })
    }
    const event = String(req.body?.event ?? '')
    const payload = req.body?.payload ?? {}
    const razorpayOrderId = payload.order?.entity?.id ?? payload.payment?.entity?.order_id ?? ''
    if (!['order.paid', 'order.placed'].includes(event) || !razorpayOrderId) {
      return res.json({ ok: true, ignored: true })
    }
    const rows = await query('SELECT id, shipping_json FROM orders WHERE razorpay_order_id = :rz LIMIT 1', {
      rz: String(razorpayOrderId),
    })
    if (!rows[0] || !isMagicOrder(rows[0])) return res.json({ ok: true, ignored: true })
    const result = await syncMagicCheckoutOrder({ orderId: rows[0].id })
    // Razorpay not showing the payment yet: answer 503 so the webhook is retried.
    if (result.waiting) return res.status(503).json({ ok: false, waiting: true })
    res.json({ ok: true, status: result.status })
  } catch (err) {
    // A 5xx makes Razorpay retry the webhook later.
    next(err)
  }
})

export default router
