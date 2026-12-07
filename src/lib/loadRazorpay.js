const STANDARD = 'https://checkout.razorpay.com/v1/checkout.js'
// Magic Checkout has its own script (same `Razorpay` constructor, plus `one_click_checkout`).
const MAGIC = 'https://checkout.razorpay.com/v1/magic-checkout.js'

const loading = new Map()

export function loadRazorpayScript({ magic = false } = {}) {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  const src = magic ? MAGIC : STANDARD
  if (loading.has(src)) return loading.get(src)
  // The standard script may already be on the page from somewhere else.
  if (!magic && window.Razorpay) return Promise.resolve(window.Razorpay)
  const promise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`)
    if (existing) {
      if (window.Razorpay) return resolve(window.Razorpay)
      existing.addEventListener('load', () => resolve(window.Razorpay))
      existing.addEventListener('error', reject)
      return
    }
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.onload = () => resolve(window.Razorpay)
    s.onerror = (e) => {
      loading.delete(src)
      reject(e)
    }
    document.body.appendChild(s)
  })
  loading.set(src, promise)
  return promise
}
