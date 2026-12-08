import { roles } from "@lastbite/contracts";
import type { Role } from "@lastbite/contracts";
import { readConfig } from "./config.js";
import { connectFirebase } from "./firebase.js";

const [email, role] = process.argv.slice(2);
if (!email || !roles.includes(role as Role)) {
  throw new Error("Usage: npm run grant-role -w @lastbite/api -- EMAIL consumer|provider|admin");
}

const { auth } = connectFirebase(readConfig());
const user = await auth.getUserByEmail(email);
await auth.setCustomUserClaims(user.uid, { ...user.customClaims, role });
await auth.revokeRefreshTokens(user.uid);
console.log(`Role set to ${role}. The user must sign in again.`);
