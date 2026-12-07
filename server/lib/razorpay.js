/**
 * Razorpay Orders API (server-side). Set RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET in .env
 * or store in admin_settings via Settings page.
 */

import crypto from 'node:crypto'
import { query } from '../config/db.js'

async function getSetting(key) {
  const rows = await query('SELECT setting_value FROM admin_settings WHERE setting_key = :k LIMIT 1', {
    k: key,
  })
  return rows[0]?.setting_value?.trim() ?? ''
}

export async function getRazorpayCredentials() {
  const envId = process.env.RAZORPAY_KEY_ID?.trim()
  const envSecret = process.env.RAZORPAY_KEY_SECRET?.trim()
  if (envId && envSecret) return { keyId: envId, keySecret: envSecret, source: 'env' }

  const keyId = await getSetting('razorpay_key_id')
  const keySecret = await getSetting('razorpay_key_secret')
  if (keyId && keySecret) return { keyId, keySecret, source: 'db' }

  return null
}

/** `extra` adds fields to the order body, e.g. Magic Checkout's line_items and line_items_total. */
export async function createRazorpayOrder({ amountPaise, receipt, notes = {}, extra = {} }) {
  const creds = await getRazorpayCredentials()
  if (!creds) {
    const err = new Error('Razorpay is not configured')
    err.code = 'RAZORPAY_NOT_CONFIGURED'
    throw err
  }

  const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ...extra,
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes,
    }),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error?.description || 'Razorpay order creation failed')
    err.code = 'RAZORPAY_API_ERROR'
    throw err
  }
  return { ...data, keyId: creds.keyId }
}

/** Full refund of a captured payment. Resolves `{ id, alreadyRefunded }`. */
export async function refundRazorpayPayment({ paymentId, notes = {} }) {
  const creds = await getRazorpayCredentials()
  if (!creds) {
    const err = new Error('Razorpay is not configured')
    err.code = 'RAZORPAY_NOT_CONFIGURED'
    throw err
  }

  const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ notes }),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const description = data.error?.description || 'Razorpay refund failed'
    if (/fully refunded/i.test(description)) return { id: null, alreadyRefunded: true }
    const err = new Error(description)
    err.code = 'RAZORPAY_API_ERROR'
    throw err
  }
  return { id: data.id, alreadyRefunded: false }
}

async function razorpayGet(path) {
  const creds = await getRazorpayCredentials()
  if (!creds) {
    const err = new Error('Razorpay is not configured')
    err.code = 'RAZORPAY_NOT_CONFIGURED'
    throw err
  }
  const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')
  const res = await fetch(`https://api.razorpay.com/v1${path}`, { headers: { Authorization: `Basic ${auth}` } })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error?.description || `Razorpay request failed (${res.status})`)
    err.code = 'RAZORPAY_API_ERROR'
    throw err
  }
  return data
}

/** An order as Razorpay has it now (Magic Checkout adds customer_details, promotions, shipping_fee, cod_fee). */
export function fetchRazorpayOrder(orderId) {
  return razorpayGet(`/orders/${encodeURIComponent(orderId)}`)
}

/** Payments made against an order (`items`, newest first). */
export async function fetchRazorpayOrderPayments(orderId) {
  const data = await razorpayGet(`/orders/${encodeURIComponent(orderId)}/payments`)
  return Array.isArray(data.items) ? data.items : []
}

/** Webhook check: X-Razorpay-Signature is the hex HMAC-SHA256 of the raw body with the webhook secret. */
export function verifyRazorpayWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
  if (!secret || !rawBody || !signature) return false
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(String(signature))
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export async function verifyRazorpaySignature({ orderId, paymentId, signature }) {
  const creds = await getRazorpayCredentials()
  if (!creds || !orderId || !paymentId || !signature) return false
  const body = `${orderId}|${paymentId}`
  const expected = crypto.createHmac('sha256', creds.keySecret).update(body).digest('hex')
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(signature)))
  } catch {
    return false
  }
}
