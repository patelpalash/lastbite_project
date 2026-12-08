import { z } from "zod";

export const roles = ["consumer", "provider", "admin"] as const;
export type Role = (typeof roles)[number];

export function roleFromClaim(claim: unknown): Role {
  return claim === "provider" || claim === "admin" ? claim : "consumer";
}

const dietaryOptions = ["vegetarian", "vegan", "gluten-free", "dairy-free", "halal", "contains-nuts"] as const;
export type Dietary = (typeof dietaryOptions)[number];

export const dietaryLabels: Record<Dietary, string> = {
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  "gluten-free": "Gluten-free",
  "dairy-free": "Dairy-free",
  halal: "Halal",
  "contains-nuts": "Contains nuts",
};

export const listingFields = z.strictObject({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(500),
  provider: z.string().trim().min(2).max(100),
  originalPriceCents: z.number().int().min(0).max(1_000_000),
  discountedPriceCents: z.number().int().min(0).max(1_000_000),
  quantity: z.number().int().min(0).max(1000),
  dietary: z.array(z.enum(dietaryOptions)).max(6)
    .transform((values) => [...new Set(values)]),
  pickupTime: z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString()),
});

export type ListingInput = z.infer<typeof listingFields>;

export interface Listing extends ListingInput {
  id: string;
  status: "active" | "cancelled";
  createdAt: string;
  updatedAt: string;
  lastAction: "created" | "updated" | "cancelled";
}

export function listingState(listing: Listing, now = Date.now()) {
  if (listing.status === "cancelled") return "cancelled";
  if (Date.parse(listing.pickupTime) <= now) return "pickup-ended";
  return listing.quantity === 0 ? "sold-out" : "active";
}

export interface Overview {
  total: number;
  active: number;
  providersWithListings: number;
  availableMeals: number;
  listings: Listing[];
}

export interface ClientConfig {
  firebase: { projectId: string; apiKey: string; authDomain: string; appId: string };
  authEmulatorUrl?: string;
}

export const demoAccounts = {
  admin: { uid: "demo-admin", email: "admin@lastbite.test", password: "lastbite-demo", name: "LastBite Admin" },
  provider: { uid: "demo-provider", email: "provider@lastbite.test", password: "lastbite-demo", name: "The Green Table" },
  secondProvider: { uid: "demo-second-provider", email: "bakery@lastbite.test", password: "lastbite-demo", name: "Morgen Bakery" },
} as const;
