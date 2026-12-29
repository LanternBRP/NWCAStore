import { Router } from "express";

export interface PrintfulRouterOptions {
  fetch?: typeof globalThis.fetch;
  env?: Partial<Pick<NodeJS.ProcessEnv, "PRINTFUL_API_TOKEN" | "PRINTFUL_STORE_IDS">>;
  /** Primarily useful for tests; always bounded to 1–10,000 milliseconds. */
  timeoutMs?: number;
}

const PROVIDER_URL = "https://api.printful.com/store/products";
const MAX_ID = Number.MAX_SAFE_INTEGER;
const MAX_OFFSET = 1_000_000;
const MAX_LIMIT = 100;
const DEFAULT_TIMEOUT_MS = 8_000;

type JsonObject = Record<string, unknown>;

function object(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integer(value: string, minimum: number, maximum: number): number | undefined {
  if (!/^(0|[1-9]\d{0,15})$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : undefined;
}

function publicId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= MAX_ID;
}

/** Never spread provider objects: even public-looking fields must be scalar. */
function publicProduct(source: JsonObject, token: string, variant = false): JsonObject {
  const result: JsonObject = {};
  if (publicId(source.id)) result.id = source.id;
  const fields = variant
    ? ["name", "thumbnail_url", "brand", "retail_price", "color", "size", "description", "badge"]
    : ["name", "thumbnail_url", "brand", "description", "badge"];
  for (const field of fields) {
    const value = source[field];
    // Also reject credentials reflected into an otherwise permitted public field.
    if (typeof value === "string" && !value.includes(token)) result[field] = value;
  }
  for (const field of ["rating", "reviews"]) {
    const value = source[field];
    if (typeof value === "number" && Number.isFinite(value)) result[field] = value;
  }
  if (variant && Array.isArray(source.files) && object(source.files[0])) {
    const created = source.files[0].created;
    if (typeof created === "number" && Number.isFinite(created) && created >= 0) {
      // Shop uses only files[0].created for sorting; never expose file URLs or metadata.
      result.files = [{ created }];
    }
  }
  return result;
}

function publicResponse(body: unknown, detail: boolean, token: string): JsonObject {
  if (!object(body)) throw new Error("Invalid provider response");
  if (detail) {
    const result = body.result;
    if (!object(result) || !object(result.sync_product) || !publicId(result.sync_product.id) || !Array.isArray(result.sync_variants)) {
      throw new Error("Invalid provider response");
    }
    const firstVariant = result.sync_variants[0];
    if (firstVariant !== undefined && (!object(firstVariant) || !publicId(firstVariant.id))) {
      throw new Error("Invalid provider response");
    }
    return {
      result: {
        sync_product: publicProduct(result.sync_product, token),
        sync_variants: firstVariant === undefined ? [] : [publicProduct(firstVariant as JsonObject, token, true)],
      },
    };
  }
  if (!Array.isArray(body.result)) throw new Error("Invalid provider response");
  const result = body.result.map((product: unknown) => {
    if (!object(product) || !publicId(product.id)) throw new Error("Invalid provider response");
    return publicProduct(product, token);
  });
  const response: JsonObject = { result };
  if (object(body.paging)) {
    const paging: JsonObject = {};
    for (const field of ["total", "offset", "limit"]) {
      const value = body.paging[field];
      if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) paging[field] = value;
    }
    response.paging = paging;
  }
  return response;
}

/** Mount at /api/printful, before static files and the SPA fallback. */
export function createPrintfulRouter(options: PrintfulRouterOptions = {}): Router {
  const router = Router();
  const fetchProvider = options.fetch ?? globalThis.fetch;
  const env = options.env ?? process.env;
  const requestedTimeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutMs = Number.isFinite(requestedTimeout)
    ? Math.min(10_000, Math.max(1, Math.floor(requestedTimeout)))
    : DEFAULT_TIMEOUT_MS;

  // One closed handler also blocks Express's implicit HEAD/OPTIONS support and
  // prevents unmatched routes from falling through to a frontend HTML response.
  router.use(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const invalid = () => res.status(400).json({ error: "Invalid Printful product request." });
    const detailMatch = /^\/store\/products\/([1-9]\d{0,15})$/.exec(req.path);
    if (req.method !== "GET" || (req.path !== "/store/products" && !detailMatch)) {
      invalid();
      return;
    }
    const id = detailMatch ? integer(detailMatch[1], 1, MAX_ID) : undefined;
    if (detailMatch && id === undefined) {
      invalid();
      return;
    }

    // Read raw query keys: Express's object parser can discard prototype keys.
    const query = new URL(req.url, "http://localhost").searchParams;
    const upstreamQuery = new URLSearchParams();
    for (const key of query.keys()) {
      if (detailMatch || (key !== "offset" && key !== "limit") || query.getAll(key).length !== 1) {
        invalid();
        return;
      }
      const value = integer(query.get(key)!, key === "offset" ? 0 : 1, key === "offset" ? MAX_OFFSET : MAX_LIMIT);
      if (value === undefined) {
        invalid();
        return;
      }
      upstreamQuery.set(key, String(value));
    }

    const token = env.PRINTFUL_API_TOKEN?.trim();
    const stores = env.PRINTFUL_STORE_IDS?.split(",").map(store => store.trim()) ?? [];
    if (!token || /[\x00-\x1f\x7f]/.test(token) || stores.length === 0 || stores.some(store => integer(store, 1, MAX_ID) === undefined)) {
      res.status(503).json({ error: "Printful products are not configured." });
      return;
    }
    const selectedStore = req.get("X-PF-Store-Id");
    if (!selectedStore || integer(selectedStore, 1, MAX_ID) === undefined || !stores.includes(selectedStore)) {
      invalid();
      return;
    }

    try {
      const url = new URL(detailMatch ? `${PROVIDER_URL}/${id}` : PROVIDER_URL);
      url.search = upstreamQuery.toString();
      const upstream = await fetchProvider(url.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          "X-PF-Store-Id": selectedStore,
        },
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!upstream.ok) throw new Error("Provider unavailable");
      const body = publicResponse(await upstream.json(), !!detailMatch, token);
      // Last line of defense for accidental secret reflection, including numeric
      // public fields or escaped strings. Never emit any part of an unsafe body.
      if (JSON.stringify(body).includes(token) || JSON.stringify(body).includes(JSON.stringify(token).slice(1, -1))) {
        throw new Error("Unsafe provider response");
      }
      res.json(body);
    } catch {
      // Do not log credentials, network exceptions, provider bodies or statuses.
      res.status(502).json({ error: "Printful products are temporarily unavailable." });
    }
  });
  return router;
}
