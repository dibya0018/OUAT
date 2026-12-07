/**
 * The catalogue tools agents can call: names, descriptions and input schemas. Shared by the MCP
 * server (server/agent/mcp.js, which runs them) and the WebMCP tools in the browser
 * (src/lib/agentTools.js, which forward them to that server). Plain module: Node imports it too.
 */
import { COLLECTION_SLUGS } from './collections.js'
import { POLICIES } from '../pages/policies/policyContent.js'

/** MCP tool annotations; browsers' WebMCP reads readOnlyHint and ignores the rest. */
export const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }

export const POLICY_SLUGS = Object.keys(POLICIES)

export const CATALOGUE_TOOLS = {
  list_collections: {
    name: 'list_collections',
    title: 'List collections',
    description:
      'List the product collections (glassware, candles, kitchenware, jewellery) with their page URLs and how many products each has.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READ_ONLY,
  },
  search_products: {
    name: 'search_products',
    title: 'Search products',
    description:
      "Find products by keywords, collection, price or stock. Returns each product's slug, name, price in INR, whether it is in stock, a short description and its URL. Call with no arguments to list everything.",
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to look for in the name and description, e.g. "floral candle" or "wine glass".' },
        collection: { type: 'string', enum: COLLECTION_SLUGS, description: 'Only this collection.' },
        max_price: { type: 'number', minimum: 0, description: 'Highest price in INR.' },
        in_stock_only: { type: 'boolean', description: 'Only products that can be ordered now.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Most results to return (default 20).' },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  get_product: {
    name: 'get_product',
    title: 'Get product details',
    description:
      'Full details of one product: price and size options, stock, materials, size, care instructions, shipping, photos and URL.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description: 'The product slug: the last part of its URL, e.g. "valley-of-flowers". search_products returns it.',
        },
      },
      required: ['slug'],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  get_policy: {
    name: 'get_policy',
    title: 'Get store policy',
    description: "The store's shipping, returns and refunds, privacy, or terms of service policy, in full.",
    inputSchema: {
      type: 'object',
      properties: { policy: { type: 'string', enum: POLICY_SLUGS, description: 'Which policy.' } },
      required: ['policy'],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
}
