import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import App from './App'
import AgentBridge from './components/AgentBridge'
import { CartProvider } from './context/CartProvider'
import { CheckoutProvider } from './context/CheckoutProvider'
import { AuthProvider } from './context/AuthProvider'
import { initAnalytics } from './lib/analytics'
import { initImageSkeleton } from './lib/imageSkeleton'
import { registerAgentTools } from './lib/agentTools'
import './index.css'

// Loads GA4 / Meta Pixel / GTM only when their env IDs are present.
initAnalytics()
// Shimmer placeholder behind every photo until it has loaded.
initImageSkeleton()
// Tools for AI agents in the visitor's browser (WebMCP), before React starts so they're there on load.
registerAgentTools()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <AuthProvider>
          <CartProvider>
            <CheckoutProvider>
              <App />
              <AgentBridge />
            </CheckoutProvider>
          </CartProvider>
        </AuthProvider>
      </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
)
