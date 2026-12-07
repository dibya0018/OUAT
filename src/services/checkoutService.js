import { apiGet, apiPost } from '../lib/api'

export function getPaymentConfig() {
  return apiGet('/payments/config')
}

export function validateCoupon(code, items) {
  return apiPost('/payments/coupon/validate', { code, items })
}

export function checkoutCod(payload) {
  return apiPost('/payments/checkout/cod', payload)
}

export function checkoutRazorpay(payload) {
  return apiPost('/payments/checkout/razorpay', payload)
}

export function verifyRazorpayPayment(body) {
  return apiPost('/payments/razorpay/verify', body)
}

/** Magic Checkout: create the order from the cart; returns the Razorpay order to open. */
export function checkoutMagic(payload) {
  // Signed in: the token links the order to the account even if Razorpay gets a different email.
  return apiPost('/payments/checkout/magic', payload, { auth: true })
}

/** Magic Checkout: ask the server to read the order back from Razorpay and confirm it if paid / placed. */
export function confirmMagicCheckout(body) {
  return apiPost('/payments/razorpay/magic/confirm', body)
}
