import { randomUUID } from "node:crypto";
import express from "express";
import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { roleFromClaim } from "@lastbite/contracts";
import type { Role, ClientConfig } from "@lastbite/contracts";
import { errorCode, HttpError } from "./errors.js";
import { listingService } from "./listings.js";
import type { Actor } from "./listings.js";

const tokenErrors = new Set([
  "auth/argument-error",
  "auth/id-token-expired",
  "auth/id-token-revoked",
  "auth/invalid-id-token",
  "auth/user-disabled",
  "auth/user-not-found",
]);

export function log(severity: "INFO" | "ERROR", message: string, fields: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ severity, message, ...fields }));
}

function requireRole(auth: Auth, ...roles: Role[]): RequestHandler {
  return async (req, res, next) => {
    const token = /^Bearer ([^\s]+)$/i.exec(req.get("authorization") ?? "")?.[1];
    if (!token) throw new HttpError(401, "Sign in to continue.");
    let identity;
    try {
      identity = await auth.verifyIdToken(token, true);
    } catch (error) {
      const code = errorCode(error);
      if (typeof code === "string" && tokenErrors.has(code)) {
        throw new HttpError(401, "Your session is invalid or expired. Sign in again.");
      }
      throw error;
    }
    const role = roleFromClaim(identity.role);
    if (!roles.includes(role)) throw new HttpError(403, "You do not have access to this workspace.");
    res.locals.actor = { uid: identity.uid, role } satisfies Actor;
    next();
  };
}

function documentId(id: string | string[]): string {
  if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) throw new HttpError(404, "Listing not found.");
  return id;
}

export function createApp({ auth, db, client }: { auth: Auth; db: Firestore; client: ClientConfig }) {
  const app = express();
  const listings = listingService(db);
  const provider = requireRole(auth, "provider", "admin");
  const admin = requireRole(auth, "admin");
  app.disable("x-powered-by");

  app.use("/api", (req, res, next) => {
    const requestId = randomUUID();
    const started = Date.now();
    res.locals.requestId = requestId;
    res.set({ "X-Request-Id": requestId, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
    res.on("finish", () => {
      log(res.statusCode >= 500 ? "ERROR" : "INFO", "HTTP request", {
        requestId,
        method: req.method,
        route: req.route?.path ?? "unmatched",
        status: res.statusCode,
        durationMs: Date.now() - started,
      });
    });
    next();
  });
  app.use(express.json({ limit: "16kb" }));

  app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "lastbite-api" }));
  app.get("/api/config", (_req, res) => res.json(client));
  app.get("/api/food", async (_req, res) => res.json({ listings: await listings.browse() }));
  app.get("/api/food/:id", async (req, res) => res.json(await listings.getPublic(documentId(req.params.id))));
  app.get("/api/provider/listings", provider, async (_req, res) => {
    res.json({ listings: await listings.forOwner(res.locals.actor) });
  });
  app.post("/api/provider/listings", provider, async (req, res) => {
    const listing = await listings.create(res.locals.actor, req.body);
    res.status(201).location(`/api/food/${listing.id}`).json(listing);
  });
  app.patch("/api/provider/listings/:id", provider, async (req, res) => {
    res.json(await listings.update(res.locals.actor, documentId(req.params.id), req.body));
  });
  app.delete("/api/provider/listings/:id", provider, async (req, res) => {
    await listings.cancel(res.locals.actor, documentId(req.params.id));
    res.sendStatus(204);
  });
  app.get("/api/admin/overview", admin, async (_req, res) => res.json(await listings.overview()));
  app.use((_req, _res, next) => next(new HttpError(404, "Endpoint not found.")));

  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message, fields: error.fields });
      return;
    }
    if (error?.type === "entity.parse.failed" || error?.type === "entity.too.large") {
      const tooLarge = error.type === "entity.too.large";
      res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? "Request body is too large." : "Send valid JSON." });
      return;
    }
    log("ERROR", "Request failed", { requestId: res.locals.requestId, code: errorCode(error) });
    res.status(500).json({ error: "The server could not complete this request.", requestId: res.locals.requestId });
  };
  app.use(handleError);
  return app;
}
