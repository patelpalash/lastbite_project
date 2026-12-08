import { demoAccounts } from "@lastbite/contracts";
import type { ListingInput } from "@lastbite/contracts";
import { readConfig } from "./config.js";
import { errorCode } from "./errors.js";
import { connectFirebase } from "./firebase.js";
import { listingCollection } from "./listings.js";

const config = readConfig();
if (!config.demo) throw new Error("Demo fixtures can only be created in the loopback emulators.");
const { auth, db } = connectFirebase(config);

try {
  for (const [key, account] of Object.entries(demoAccounts)) {
    try {
      await auth.getUser(account.uid);
    } catch (error) {
      if (errorCode(error) !== "auth/user-not-found") throw error;
      await auth.createUser({ uid: account.uid, email: account.email, displayName: account.name, password: account.password });
    }
    await auth.setCustomUserClaims(account.uid, { role: key === "admin" ? "admin" : "provider" });
  }

  const pickup = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const fixtures: (ListingInput & { id: string; ownerId: string })[] = [
    {
      id: "demo-market-harvest-bowl",
      name: "Market harvest bowl",
      description: "Roasted seasonal vegetables, lemon chickpeas and herbed grains with tahini dressing.",
      provider: demoAccounts.provider.name,
      ownerId: demoAccounts.provider.uid,
      originalPriceCents: 1190,
      discountedPriceCents: 490,
      quantity: 6,
      dietary: ["vegan"],
      pickupTime: pickup(3),
    },
    {
      id: "demo-surprise-pastry-box",
      name: "Surprise pastry box",
      description: "An assorted box of four unsold pastries from the morning bake.",
      provider: demoAccounts.secondProvider.name,
      ownerId: demoAccounts.secondProvider.uid,
      originalPriceCents: 1250,
      discountedPriceCents: 450,
      quantity: 4,
      dietary: ["vegetarian"],
      pickupTime: pickup(4),
    },
    {
      id: "demo-roasted-tomato-soup",
      name: "Roasted tomato soup",
      description: "Slow-roasted tomatoes and fresh basil, packed and ready to reheat at home.",
      provider: demoAccounts.provider.name,
      ownerId: demoAccounts.provider.uid,
      originalPriceCents: 780,
      discountedPriceCents: 320,
      quantity: 8,
      dietary: ["vegan", "gluten-free"],
      pickupTime: pickup(5),
    },
  ];

  const now = new Date().toISOString();
  for (const { id, ...fields } of fixtures) {
    const ref = db.collection(listingCollection).doc(id);
    try {
      await ref.create({ ...fields, status: "active", lastAction: "created", createdAt: now, updatedAt: now });
    } catch (error) {
      if (errorCode(error) !== 6) throw error;
    }
  }
  console.log("Demo users and listings are available in the local emulators.");
} finally {
  await db.terminate();
}
