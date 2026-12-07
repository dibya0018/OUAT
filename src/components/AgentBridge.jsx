import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../hooks/useCart'
import { connectAgentBridge } from '../lib/agentTools'

/** Gives the in-browser agent tools (src/lib/agentTools.js) the cart and router. Renders nothing. */
export default function AgentBridge() {
  const cart = useCart()
  const navigate = useNavigate()
  useEffect(() => {
    connectAgentBridge({ cart, navigate })
  }, [cart, navigate])
  return null
}
