import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { demoAccounts } from "@lastbite/contracts";
import type { Listing, ListingInput, Overview } from "@lastbite/contracts";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { connectFirebase } from "../src/firebase.js";
import { listingCollection } from "../src/listings.js";

const config = readConfig();
assert.equal(config.demo, true, "Run this suite against the local demo emulators.");
const { auth, db } = connectFirebase(config);
const server = createServer(createApp({ auth, db, client: config.client }));
const createdIds: string[] = [];
let baseUrl: string;
let provider: string;
let otherProvider: string;
let administrator: string;
let consumer: string;

async function emulatorAuth(endpoint: string, email: string, password: string): Promise<string> {
  const url = `${config.client.authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:${endpoint}?key=lastbite-emulator-key`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200);
  const { idToken } = await response.json() as { idToken: string };
  return idToken;
}

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  baseUrl = `http://127.0.0.1:${address.port}/api`;
  const accounts = [demoAccounts.provider, demoAccounts.secondProvider, demoAccounts.admin];
  [provider, otherProvider, administrator] = await Promise.all(accounts.map(
    (account) => emulatorAuth("signInWithPassword", account.email, account.password),
  ));
  consumer = await emulatorAuth("signUp", `consumer-${Date.now()}@lastbite.test`, "consumer-demo-password");
});

after(async () => {
  try {
    await Promise.all(createdIds.map((id) => db.collection(listingCollection).doc(id).delete()));
  } finally {
    server.close();
    await db.terminate();
  }
});

function request(path: string, { method = "GET", token, body }: { method?: string; token?: string; body?: unknown } = {}) {
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  return fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

function example(changes: Partial<ListingInput> = {}): ListingInput {
  return {
    name: "Test seasonal lunch",
    description: "Three surplus portions of seasonal lunch.",
    provider: "Integration Test Café",
    originalPriceCents: 900,
    discountedPriceCents: 350,
    quantity: 3,
    dietary: ["vegetarian"],
    pickupTime: new Date(Date.now() + 3_600_000).toISOString(),
    ...changes,
  };
}

async function create(token: string, input = example()): Promise<Listing> {
  const response = await request("/provider/listings", { method: "POST", token, body: input });
  assert.equal(response.status, 201);
  const listing = await response.json() as Listing;
  createdIds.push(listing.id);
  assert.equal(response.headers.get("location"), `/api/food/${listing.id}`);
  return listing;
}

test("health returns a structured success response with a request ID", async () => {
  const response = await request("/health");
  assert.equal(response.status, 200);
  assert.ok(response.headers.get("x-request-id"));
  assert.deepEqual(await response.json(), { status: "ok", service: "lastbite-api" });
});

test("public browsing and details read seeded Firestore listings", async () => {
  const response = await request("/food");
  assert.equal(response.status, 200);
  const { listings } = await response.json() as { listings: Listing[] };
  assert.ok(listings.some(({ id }) => id === "demo-market-harvest-bowl"));
  const detail = await request("/food/demo-market-harvest-bowl");
  assert.equal(detail.status, 200);
  const body = await detail.json() as Listing;
  assert.equal(body.name, "Market harvest bowl");
  assert.equal(body.discountedPriceCents, 490);
  assert.equal("ownerId" in body, false);
});

test("missing and invalid tokens are rejected, and consumers cannot manage listings", async () => {
  assert.equal((await request("/provider/listings")).status, 401);
  assert.equal((await request("/provider/listings", { token: "invalid-token" })).status, 401);
  assert.equal((await request("/provider/listings", { method: "POST", token: consumer, body: example() })).status, 403);
  assert.equal((await request("/admin/overview", { token: consumer })).status, 403);
  assert.equal((await request("/admin/overview", { token: provider })).status, 403);
});

test("invalid prices, pickup time, quantity and ownership fields are rejected", async () => {
  for (const body of [
    example({ discountedPriceCents: 950 }),
    example({ pickupTime: "2020-01-01T10:00:00.000Z" }),
    example({ quantity: -1 }),
    { ...example(), ownerId: "demo-admin", role: "admin" },
  ]) {
    const response = await request("/provider/listings", { method: "POST", token: provider, body });
    assert.equal(response.status, 400);
    assert.ok(Object.keys((await response.json()).fields).length > 0);
  }
  const malformed = await fetch(`${baseUrl}/provider/listings`, {
    method: "POST",
    headers: { Authorization: `Bearer ${provider}`, "Content-Type": "application/json" },
    body: "{",
  });
  assert.equal(malformed.status, 400);
});

test("a provider can create, edit and cancel a listing through Firestore", async () => {
  const listing = await create(provider);
  assert.equal(listing.quantity, 3);
  assert.equal(listing.status, "active");
  const path = `/provider/listings/${listing.id}`;
  const publicPath = `/food/${listing.id}`;
  const lot = await request("/provider/listings", { token: provider });
  assert.ok((await lot.json()).listings.some((item: Listing) => item.id === listing.id));
  const updated = await request(path, { method: "PATCH", token: provider, body: { quantity: 7 } });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).quantity, 7);
  assert.equal((await (await request(publicPath)).json()).quantity, 7);

  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await request(path, { method: "DELETE", token: provider })).status, 204);
  }
  assert.equal((await request(publicPath)).status, 404);
  assert.ok(!(await (await request("/food")).json()).listings.some((item: Listing) => item.id === listing.id));
  assert.equal((await request(path, { method: "PATCH", token: provider, body: { quantity: 2 } })).status, 409);
});

test("a different provider cannot read or change private records, but admins can manage them", async () => {
  const listing = await create(provider);
  const path = `/provider/listings/${listing.id}`;
  const response = await request("/provider/listings", { token: otherProvider });
  assert.ok(!(await response.json()).listings.some((item: Listing) => item.id === listing.id));
  assert.equal((await request(path, { method: "PATCH", token: otherProvider, body: { quantity: 1 } })).status, 404);
  assert.equal((await request(path, { method: "DELETE", token: otherProvider })).status, 404);
  const before = await request("/admin/overview", { token: administrator });
  assert.equal(before.status, 200);
  const initial = await before.json() as Overview;
  assert.ok(initial.providersWithListings >= 2 && initial.listings.some((item) => item.id === listing.id));
  assert.equal((await request(path, { method: "DELETE", token: administrator })).status, 204);
  const after = await (await request("/admin/overview", { token: administrator })).json() as Overview;
  assert.equal(after.active, initial.active - 1);
  assert.equal(after.availableMeals, initial.availableMeals - listing.quantity);
  assert.equal(after.total, initial.total);
});

test("sold-out listings are excluded from public reads", async () => {
  const listing = await create(provider, example({ quantity: 0 }));
  assert.equal((await request(`/food/${listing.id}`)).status, 404);
  const response = await request("/food");
  assert.ok(!(await response.json()).listings.some((item: Listing) => item.id === listing.id));
});
