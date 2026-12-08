import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { AppConfig } from "./config.js";

export function connectFirebase(config: AppConfig) {
  const app = initializeApp(config.demo ? { projectId: config.projectId } : {
    projectId: config.projectId,
    credential: applicationDefault(),
  });
  return { auth: getAuth(app), db: getFirestore(app) };
}
