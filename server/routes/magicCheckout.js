/**
 * Razorpay Magic Checkout: "URL for shipping info".
 * Razorpay POSTs the customer's address(es); we answer, per address, whether we deliver there,
 * the shipping fee and whether COD is offered (fees in paise).
 *
 * Dashboard URL: https://<your-domain>/api/razorpay/shipping-info
 *
 * .env (all optional):
 *   SHIPPING_FEE_INR            flat shipping fee, default 0 (free)
 *   COD_FEE_INR                 extra fee for cash on delivery, default 0
 *   RAZORPAY_SHIPPING_SECRET    the secret entered under "Enable Secret Key"; when set,
 *                               requests without a valid X-Razorpay-Signature are rejected
 */

import crypto from 'node:crypto'
import { Router } from 'express'
import { query } from '../config/db.js'
import { checkServiceability, isDelhiveryConfigured } from '../lib/delhivery.js'

const router = Router()

function inrToPaise(key) {
  const n = Number(process.env[key])
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0
}

function signatureValid(req) {
  const secret = process.env.RAZORPAY_SHIPPING_SECRET?.trim()
  if (!secret) return true
  const given = String(req.get('x-razorpay-signature') ?? '')
  if (!given || !req.rawBody) return false
  const expected = crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(given)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

async function codEnabled() {
  const rows = await query(`SELECT setting_value FROM admin_settings WHERE setting_key = 'cod_enabled' LIMIT 1`)
  return rows[0]?.setting_value !== '0'
}

/** Delivery options for one address, in the shape Razorpay expects. */
async function shippingFor(address, { allowCod, shippingFee, codFee }) {
  const id = String(address?.id ?? '')
  const zipcode = String(address?.zipcode ?? '')
  const country = String(address?.country ?? 'IN').toUpperCase()
  const result = (method) => ({ id, zipcode, country, shipping_methods: [method] })
  const method = {
    id: 'standard',
    name: 'Standard delivery',
    description: 'Delivered in 3-8 business days',
    shipping_fee: shippingFee,
    cod_fee: codFee,
  }

  if (country !== 'IN') {
    return result({ ...method, serviceable: false, cod: false, description: 'We ship within India only' })
  }

  if (!isDelhiveryConfigured()) {
    return result({ ...method, serviceable: true, cod: allowCod })
  }

  try {
    const s = await checkServiceability(zipcode)
    return result({
      ...method,
      serviceable: s.serviceable,
      cod: allowCod && s.serviceable && s.cod,
      ...(s.serviceable ? {} : { description: s.embargo ? 'Delivery to this pincode is paused for now' : 'We do not deliver to this pincode yet' }),
    })
  } catch (err) {
    if (err.code === 'BAD_PINCODE') {
      return result({ ...method, serviceable: false, cod: false, description: 'Enter a valid 6-digit pincode' })
    }
    // Courier lookup failed: still take prepaid orders rather than block checkout.
    console.warn('[magic-checkout] pincode lookup failed:', zipcode, err.message)
    return result({ ...method, serviceable: true, cod: false })
  }
}

router.post('/razorpay/shipping-info', async (req, res, next) => {
  try {
    if (!signatureValid(req)) {
      return res.status(401).json({ error: 'Invalid signature' })
    }
    const addresses = Array.isArray(req.body?.addresses) ? req.body.addresses.slice(0, 20) : []
    const opts = {
      allowCod: await codEnabled(),
      shippingFee: inrToPaise('SHIPPING_FEE_INR'),
      codFee: inrToPaise('COD_FEE_INR'),
    }
    const results = await Promise.all(addresses.map((a) => shippingFor(a, opts)))
    res.json({ addresses: results })
  } catch (err) {
    next(err)
  }
})

export default router
