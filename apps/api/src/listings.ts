import { listingFields, listingState } from "@lastbite/contracts";
import type { Listing, ListingInput, Overview, Role } from "@lastbite/contracts";
import type { Firestore, QueryDocumentSnapshot } from "firebase-admin/firestore";
import { HttpError } from "./errors.js";

export interface Actor { uid: string; role: Role }
type StoredListing = Omit<Listing, "id"> & { ownerId: string };

export const listingCollection = "foodListings";
const patchFields = listingFields.partial();

function validate<T>(result: { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }): T {
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[String(issue.path[0] ?? "listing")] = issue.message;
  }
  throw new HttpError(400, "Check the listing fields and try again.", fields);
}

function checkListing(listing: ListingInput, checkPickup: boolean) {
  if (listing.discountedPriceCents > listing.originalPriceCents) {
    throw new HttpError(400, "Check the listing fields and try again.", {
      discountedPriceCents: "The LastBite price must be at most the original price.",
    });
  }
  if (checkPickup && Date.parse(listing.pickupTime) <= Date.now()) {
    throw new HttpError(400, "Check the listing fields and try again.", {
      pickupTime: "Choose a pickup time in the future.",
    });
  }
}

function expose(id: string, stored: StoredListing): Listing {
  const { ownerId: _ownerId, ...listing } = stored;
  return { id, ...listing };
}

function snapshotListing(snapshot: QueryDocumentSnapshot) {
  return expose(snapshot.id, snapshot.data() as StoredListing);
}

function byRecent(a: Listing, b: Listing) {
  return b.updatedAt.localeCompare(a.updatedAt);
}

export function listingService(db: Firestore) {
  const collection = db.collection(listingCollection);

  return {
    async browse(): Promise<Listing[]> {
      const now = new Date();
      const results = await collection.where("pickupTime", ">", now.toISOString()).orderBy("pickupTime").get();
      return results.docs.map(snapshotListing).filter((listing) => listingState(listing, now.getTime()) === "active");
    },
    async getPublic(id: string): Promise<Listing> {
      const snapshot = await collection.doc(id).get();
      if (!snapshot.exists) throw new HttpError(404, "Listing not found.");
      const listing = expose(id, snapshot.data() as StoredListing);
      if (listingState(listing) !== "active") throw new HttpError(404, "Listing not found.");
      return listing;
    },
    async forOwner(actor: Actor): Promise<Listing[]> {
      const results = await collection.where("ownerId", "==", actor.uid).get();
      return results.docs.map(snapshotListing).sort(byRecent);
    },
    async overview(): Promise<Overview> {
      const results = await collection.get();
      const listings = results.docs.map(snapshotListing).sort(byRecent);
      const now = Date.now();
      const active = listings.filter((listing) => listingState(listing, now) === "active");
      return {
        total: listings.length,
        active: active.length,
        availableMeals: active.reduce((sum, listing) => sum + listing.quantity, 0),
        providersWithListings: new Set(results.docs.map((snapshot) => snapshot.get("ownerId"))).size,
        listings,
      };
    },
    async create(actor: Actor, input: unknown): Promise<Listing> {
      const fields = validate(listingFields.safeParse(input));
      checkListing(fields, true);
      const now = new Date().toISOString();
      const stored: StoredListing = {
        ...fields,
        ownerId: actor.uid,
        status: "active",
        lastAction: "created",
        createdAt: now,
        updatedAt: now,
      };
      const ref = await collection.add(stored);
      return expose(ref.id, stored);
    },
    async update(actor: Actor, id: string, input: unknown): Promise<Listing> {
      const patch = validate(patchFields.safeParse(input));
      if (!Object.keys(patch).length) throw new HttpError(400, "Provide at least one listing field.");
      const ref = collection.doc(id);
      return db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const stored = ownedListing(snapshot.data(), actor);
        if (stored.status === "cancelled") throw new HttpError(409, "Cancelled listings cannot be edited.");
        const updated: StoredListing = {
          ...stored,
          ...patch,
          lastAction: "updated",
          updatedAt: new Date().toISOString(),
        };
        checkListing(updated, patch.pickupTime !== undefined && patch.pickupTime !== stored.pickupTime);
        transaction.set(ref, updated);
        return expose(id, updated);
      });
    },
    async cancel(actor: Actor, id: string): Promise<void> {
      const ref = collection.doc(id);
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const stored = ownedListing(snapshot.data(), actor);
        if (stored.status === "cancelled") return;
        transaction.update(ref, {
          status: "cancelled",
          lastAction: "cancelled",
          updatedAt: new Date().toISOString(),
        });
      });
    },
  };
}

function ownedListing(data: FirebaseFirestore.DocumentData | undefined, actor: Actor): StoredListing {
  const stored = data as StoredListing | undefined;
  if (!stored || (actor.role !== "admin" && stored.ownerId !== actor.uid)) {
    throw new HttpError(404, "Listing not found.");
  }
  return stored;
}
