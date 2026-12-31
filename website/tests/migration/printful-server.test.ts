import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPrintfulRouter, type PrintfulRouterOptions } from "../../server/printful";

// Deliberately fictional fixture credentials, never process.env or a real API key.
const SERVER_TOKEN = "fictional-server-token-for-http-tests";
const CLIENT_TOKEN = "fictional-browser-token-must-not-be-forwarded";
const ENV = { PRINTFUL_API_TOKEN: SERVER_TOKEN, PRINTFUL_STORE_IDS: "101, 202" };
const servers: Server[] = [];
const PUBLIC_LIST = {
  result: [{ id: 321, name: "NWCA Shirt", thumbnail_url: "https://example.test/shirt.png" }],
  paging: { total: 1, offset: 0, limit: 20 },
};

async function caller(options: PrintfulRouterOptions = {}) {
  const transport = vi.fn<typeof fetch>(async () => Response.json(PUBLIC_LIST));
  const app = express();
  app.use("/api/printful", createPrintfulRouter({ env: ENV, fetch: transport, ...options }));
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/printful`;
  return {
    transport,
    request: (path = "/store/products", init: RequestInit = {}) => fetch(`${base}${path}`, {
      ...init,
      headers: { "X-PF-Store-Id": "101", ...init.headers },
    }),
  };
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  })));
});

describe("Printful read-only HTTP proxy", () => {
  it("maps list fields and paging, injecting only server authorization outbound", async () => {
    const { request, transport } = await caller();
    transport.mockResolvedValueOnce(Response.json({
      ...PUBLIC_LIST,
      result: [{ ...PUBLIC_LIST.result[0], api_token: SERVER_TOKEN, external_id: "private", nested: { password: SERVER_TOKEN } }],
      paging: { ...PUBLIC_LIST.paging, token: SERVER_TOKEN },
      authorization: SERVER_TOKEN,
      extra: "not public",
    }));
    const response = await request("/store/products?offset=0&limit=20", {
      headers: { Authorization: `Bearer ${CLIENT_TOKEN}`, Cookie: "private-browser-cookie=yes", "X-Private": "not forwarded" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(PUBLIC_LIST);
    expect(response.headers.get("authorization")).toBeNull();
    expect(transport).toHaveBeenCalledTimes(1);
    const [url, init] = transport.mock.calls[0];
    expect(url).toBe("https://api.printful.com/store/products?offset=0&limit=20");
    expect(init?.method).toBe("GET");
    expect(init?.redirect).toBe("error");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.headers).toEqual({
      Accept: "application/json", Authorization: `Bearer ${SERVER_TOKEN}`, "X-PF-Store-Id": "101",
    });
    expect(JSON.stringify(init)).not.toContain(CLIENT_TOKEN);
    expect(JSON.stringify(init)).not.toContain("private-browser-cookie");
  });

  it("returns the merged-product-compatible wrapper with only the first public variant", async () => {
    const { request, transport } = await caller();
    transport.mockResolvedValueOnce(Response.json({
      result: {
        sync_product: {
          id: 321, name: "NWCA Shirt", thumbnail_url: "https://example.test/shirt.png",
          external_id: "private-product", access_token: SERVER_TOKEN, variants: 2,
        },
        sync_variants: [{
          id: 900, name: "Shirt / Large", retail_price: "29.00", brand: "Public Brand",
          color: "#000000", size: "L", description: "Public shirt description", badge: "NEW", rating: 4.5, reviews: 3,
          currency: "USD", sku: "private-sku", product: { secret: SERVER_TOKEN },
          files: [{ created: 1700000000, url: "https://example.test/private-art", filename: SERVER_TOKEN, hash: "private" }],
        }, { id: 901, name: "Other variant", token: SERVER_TOKEN }],
        token: SERVER_TOKEN,
      },
      extra: SERVER_TOKEN,
    }));
    const response = await request("/store/products/321", { headers: { "X-PF-Store-Id": "202" } });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ result: {
      sync_product: PUBLIC_LIST.result[0],
      sync_variants: [{
        id: 900, name: "Shirt / Large", retail_price: "29.00", brand: "Public Brand",
        color: "#000000", size: "L", description: "Public shirt description", badge: "NEW", rating: 4.5, reviews: 3,
        files: [{ created: 1700000000 }],
      }],
    } });
    const merged = { ...body.result.sync_variants[0], ...body.result.sync_product };
    expect(merged.id).toBe(321);
    expect(merged.name).toBe("NWCA Shirt");
    expect(merged.retail_price).toBe("29.00");
    expect(merged.files[0].created).toBe(1700000000);
    expect(JSON.stringify(body)).not.toContain(SERVER_TOKEN);
    expect(transport.mock.calls[0][0]).toBe("https://api.printful.com/store/products/321");
    expect(new Headers(transport.mock.calls[0][1]?.headers).get("X-PF-Store-Id")).toBe("202");
  });

  it("allows the bounded maximum product ID and paging values", async () => {
    const { request, transport } = await caller();
    expect((await request("/store/products?offset=1000000&limit=100")).status).toBe(200);
    transport.mockResolvedValueOnce(Response.json({ result: { sync_product: { id: Number.MAX_SAFE_INTEGER, name: "Maximum" }, sync_variants: [] } }));
    const response = await request(`/store/products/${Number.MAX_SAFE_INTEGER}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: { sync_product: { id: Number.MAX_SAFE_INTEGER, name: "Maximum" }, sync_variants: [] } });
  });

  it("drops reflected credentials and nested objects even under permitted fields", async () => {
    const { request, transport } = await caller();
    transport.mockResolvedValueOnce(Response.json({ result: [{
      id: 321, name: `Public name ${SERVER_TOKEN}`, thumbnail_url: `https://example.test/${SERVER_TOKEN}`,
      brand: { token: SERVER_TOKEN }, description: [SERVER_TOKEN], badge: { nested: "not a badge" },
      rating: { token: SERVER_TOKEN }, reviews: "3", files: [{ created: SERVER_TOKEN }],
    }] }));
    const response = await request();
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ result: [{ id: 321 }] });
    expect(text).not.toContain(SERVER_TOKEN);
  });

  it("never returns a token reflected in a numeric public field", async () => {
    const token = "123456789";
    const { request, transport } = await caller({ env: { ...ENV, PRINTFUL_API_TOKEN: token } });
    transport.mockResolvedValueOnce(Response.json({ result: [{ id: 123456789, name: "Public" }] }));
    const response = await request();
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain(token);
  });

  it.each([
    ["missing token", { PRINTFUL_STORE_IDS: "101" }],
    ["blank token", { PRINTFUL_API_TOKEN: "  ", PRINTFUL_STORE_IDS: "101" }],
    ["missing stores", { PRINTFUL_API_TOKEN: SERVER_TOKEN }],
    ["blank stores", { PRINTFUL_API_TOKEN: SERVER_TOKEN, PRINTFUL_STORE_IDS: "  " }],
    ["malformed store allowlist", { PRINTFUL_API_TOKEN: SERVER_TOKEN, PRINTFUL_STORE_IDS: "101,arbitrary" }],
    ["empty allowlist entry", { PRINTFUL_API_TOKEN: SERVER_TOKEN, PRINTFUL_STORE_IDS: "101," }],
    ["invalid token characters", { PRINTFUL_API_TOKEN: "fixture\ninvalid", PRINTFUL_STORE_IDS: "101" }],
  ])("fails closed with safe 503 when %s", async (_label, env) => {
    const { request, transport } = await caller({ env });
    const response = await request();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Printful products are not configured." });
    expect(transport).not.toHaveBeenCalled();
  });

  it("does not accept client authorization as a missing server token", async () => {
    const { request, transport } = await caller({ env: { PRINTFUL_STORE_IDS: "101" } });
    const response = await request("/store/products", { headers: { Authorization: `Bearer ${CLIENT_TOKEN}` } });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain(CLIENT_TOKEN);
    expect(transport).not.toHaveBeenCalled();
  });

  it.each(["", "999", "0", "-1", "1e2", "0101", "101, 202", "9007199254740992", "https://example.test"]) (
    "rejects absent, arbitrary, or malformed store header %j before transport", async store => {
      const { request, transport } = await caller();
      const response = await request("/store/products", { headers: { "X-PF-Store-Id": store } });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Invalid Printful product request." });
      expect(transport).not.toHaveBeenCalled();
    },
  );

  it.each([
    "/store/products/0", "/store/products/-1", "/store/products/01", "/store/products/1.5",
    "/store/products/1e3", "/store/products/9007199254740992", "/store/products/9999999999999999999999",
    "/store/products/@external-id", "/store/products/%31", "/store/products/321/extra", "/store/products/",
    "/store/products?offset=-1", "/store/products?offset=1000001", "/store/products?offset=1.2",
    "/store/products?limit=0", "/store/products?limit=101", "/store/products?limit=1e2",
    "/store/products?limit=01", "/store/products?limit=", "/store/products?limit=1&limit=2",
    "/store/products?offset=0&offset=1", "/store/products?limit[]=1", "/store/products?__proto__=secret",
    "/store/products?store_id=202", "/store/products?url=https://example.test", "/store/products?token=client",
    "/store/products/321?limit=1", "/orders", "/", "/store/products?search=shirt", "/store/products?offset=",
  ])("rejects invalid path/id/query %s without a provider call", async path => {
    const { request, transport } = await caller();
    const response = await request(path);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid Printful product request." });
    expect(transport).not.toHaveBeenCalled();
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])("blocks %s, including Express's implicit methods", async method => {
    const { request, transport } = await caller();
    const response = await request("/store/products", { method });
    expect(response.status).toBe(400);
    if (method !== "HEAD") expect(await response.json()).toEqual({ error: "Invalid Printful product request." });
    expect(transport).not.toHaveBeenCalled();
  });

  it.each([401, 403, 404, 429, 500, 503])("hides upstream status %i, error body and headers behind a safe 502", async status => {
    const { request, transport } = await caller();
    transport.mockResolvedValueOnce(new Response(`provider details ${SERVER_TOKEN}`, {
      status, headers: { Authorization: `Bearer ${SERVER_TOKEN}`, "X-Private": SERVER_TOKEN },
    }));
    const response = await request();
    expect(response.status).toBe(502);
    expect(response.headers.get("authorization")).toBeNull();
    expect(response.headers.get("x-private")).toBeNull();
    expect(await response.json()).toEqual({ error: "Printful products are temporarily unavailable." });
  });

  it("hides transport exceptions", async () => {
    const { request, transport } = await caller();
    transport.mockRejectedValueOnce(new Error(`private network detail ${SERVER_TOKEN}`));
    const response = await request();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Printful products are temporarily unavailable." });
  });

  it("aborts slow external transport with a bounded timeout and safe 502", async () => {
    const { request, transport } = await caller({ timeoutMs: 10 });
    transport.mockImplementationOnce(async (_url, init) => await new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) { reject(new Error("missing signal")); return; }
      if (signal.aborted) { reject(signal.reason); return; }
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    const response = await request();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Printful products are temporarily unavailable." });
    expect(transport.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  it("clamps a zero timeout to a positive timeout", async () => {
    const { request, transport } = await caller({ timeoutMs: 0 });
    transport.mockImplementationOnce(async (_url, init) => await new Promise<Response>((_resolve, reject) => {
      const signal = init!.signal!;
      if (signal.aborted) reject(signal.reason);
      else signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    expect((await request()).status).toBe(502);
  });

  it.each([
    null, {}, { result: {} }, { result: [null] }, { result: [{ id: "321" }] }, { result: [{ id: -1 }] },
  ])("hides malformed provider list bodies %#", async body => {
    const { request, transport } = await caller();
    transport.mockResolvedValueOnce(Response.json(body));
    const response = await request();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Printful products are temporarily unavailable." });
  });

  it.each([
    {}, { result: { sync_product: {}, sync_variants: [] } },
    { result: { sync_product: { id: 321 }, sync_variants: null } },
    { result: { sync_product: { id: 321 }, sync_variants: [null] } },
    { result: { sync_product: { id: 321 }, sync_variants: [{ id: "900" }] } },
  ])("hides malformed provider detail bodies %#", async body => {
    const { request, transport } = await caller();
    transport.mockResolvedValueOnce(Response.json(body));
    const response = await request("/store/products/321");
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Printful products are temporarily unavailable." });
  });

  it("hides invalid provider JSON", async () => {
    const { request, transport } = await caller();
    transport.mockResolvedValueOnce(new Response(`not-json ${SERVER_TOKEN}`, { status: 200 }));
    const response = await request();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Printful products are temporarily unavailable." });
  });
});
