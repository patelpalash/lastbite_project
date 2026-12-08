import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import type { ClientConfig } from "@lastbite/contracts";

const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(envFile)) loadEnvFile(envFile);

export interface AppConfig {
  projectId: string;
  port: number;
  client: ClientConfig;
  demo: boolean;
}

function required(name: string): string {
  const value = process.env[name]?.trim().replace(/^(['"])(.*)\1$/, "$2").trim();
  if (!value) throw new Error(`Set ${name} to the value from your Firebase Web App configuration.`);
  return value;
}

export function readConfig(): AppConfig {
  const mode = process.env.LASTBITE_MODE ?? "cloud";
  const port = Number(process.env.PORT ?? "4100");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a valid TCP port.");
  if (mode !== "cloud" && mode !== "demo") throw new Error("LASTBITE_MODE must be cloud or demo.");

  const authEmulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreEmulator = process.env.FIRESTORE_EMULATOR_HOST;
  if (mode === "demo") {
    const isLoopback = (host: string | undefined) => Boolean(host && /^127\.0\.0\.1:\d+$/.test(host));
    if (process.env.NODE_ENV === "production" || process.env.K_SERVICE) {
      throw new Error("Demo mode is disabled in production.");
    }
    if (!isLoopback(authEmulator) || !isLoopback(firestoreEmulator)) {
      throw new Error("Start the local Firebase emulators with npm run dev.");
    }
    const projectId = "demo-lastbite";
    return {
      projectId,
      port,
      demo: true,
      client: {
        firebase: { projectId, apiKey: "lastbite-emulator-key", authDomain: "localhost", appId: "lastbite-demo" },
        authEmulatorUrl: `http://${authEmulator}`,
      },
    };
  }

  if (authEmulator || firestoreEmulator) throw new Error("Unset Firebase emulator hosts in cloud mode.");
  const projectId = required("FIREBASE_PROJECT_ID");
  return {
    projectId,
    port,
    demo: false,
    client: {
      firebase: {
        projectId,
        apiKey: required("FIREBASE_WEB_API_KEY"),
        authDomain: required("FIREBASE_WEB_AUTH_DOMAIN"),
        appId: required("FIREBASE_WEB_APP_ID"),
      },
    },
  };
}
