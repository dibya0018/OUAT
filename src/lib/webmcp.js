/**
 * WebMCP (https://webmachinelearning.github.io/webmcp/): lets an AI agent running in the visitor's
 * browser call the page's tools directly instead of clicking through it.
 *
 * Chrome moved the API from navigator.modelContext to document.modelContext (Chrome 150–152), and
 * registerTool went from returning nothing to returning a Promise (Chrome 151). Tools are registered
 * on every context the browser (or an agent's polyfill) provides, and failures are only logged: the
 * page never depends on them.
 */

function modelContexts() {
  if (typeof document === 'undefined') return []
  return [...new Set([document.modelContext, navigator.modelContext].filter(Boolean))]
}

const warn = (name, err) => console.warn(`[webmcp] could not register ${name}:`, err?.message ?? err)

/**
 * Register tools ({ name, title, description, inputSchema, annotations, execute }).
 * Returns a function that unregisters them.
 */
export function registerTools(tools) {
  const controller = new AbortController()
  const contexts = modelContexts()
  for (const context of contexts) {
    for (const tool of tools) {
      try {
        const pending = context.registerTool(tool, { signal: controller.signal })
        if (pending && typeof pending.then === 'function') pending.catch((err) => warn(tool.name, err))
      } catch (err) {
        warn(tool.name, err)
      }
    }
  }
  return () => {
    controller.abort()
    // Before Chrome 148, tools were removed with unregisterTool rather than the signal.
    for (const context of contexts) {
      for (const tool of tools) {
        try {
          context.unregisterTool?.(tool.name)
        } catch {
          /* already gone */
        }
      }
    }
  }
}
