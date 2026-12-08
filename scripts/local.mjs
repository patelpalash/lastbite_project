import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const mode = process.argv[2];
const isWindows = process.platform === "win32";
const npm = isWindows ? "npm.cmd" : "npm";
const cache = join(root, ".cache", "firebase");
const jobs = [];
const abort = new AbortController();
let interrupted = false;

function start(command, args, env = process.env) {
  const child = spawn(command, args, {
    env,
    stdio: "inherit",
    shell: isWindows && command === npm,
    detached: !isWindows,
  });
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolve(code ?? 1));
  });
  // A background process may fail before its readiness check awaits this promise.
  void done.catch(() => {});
  const job = { child, done };
  jobs.push(job);
  return job;
}

function stop(job, signal = "SIGINT") {
  if (!job.child.pid || (job.stopping && signal === "SIGINT")) return;
  job.stopping = true;
  if (isWindows) {
    job.child.kill(signal);
    return;
  }
  try {
    process.kill(-job.child.pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}

function interrupt() {
  interrupted = true;
  abort.abort();
  for (const job of jobs.toReversed()) stop(job);
}

async function run(command, args, env) {
  if (abort.signal.aborted) throw new Error("Interrupted.");
  const status = await start(command, args, env).done;
  if (status !== 0) throw new Error(`${command} ${args.join(" ")} exited with ${status}.`);
}

async function waitFor(url) {
  const deadline = Date.now() + 120_000;
  while (!abort.signal.aborted && Date.now() < deadline) {
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(1000)]);
    const response = await fetch(url, { signal }).catch(() => undefined);
    if (response?.ok) {
      await response.body?.cancel();
      return;
    }
    await response?.body?.cancel();
    await delay(250);
  }
  throw new Error(`Emulator readiness timed out for ${url}.`);
}

async function main() {
  if (mode !== "dev" && mode !== "test") throw new Error("Use npm run dev or npm test.");
  mkdirSync(cache, { recursive: true });

  const project = "demo-lastbite";
  const { emulators } = JSON.parse(readFileSync("firebase.json", "utf8"));
  const auth = emulators.auth;
  const firestore = emulators.firestore;
  const authHost = `${auth.host}:${auth.port}`;
  const firestoreHost = `${firestore.host}:${firestore.port}`;
  const env = {
    ...process.env,
    LASTBITE_MODE: "demo",
    FIREBASE_PROJECT_ID: project,
    PORT: "4100",
    API_PROXY_TARGET: "http://127.0.0.1:4100",
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME || join(cache, "config"),
    XDG_CACHE_HOME: process.env.XDG_CACHE_HOME || cache,
    FIREBASE_EMULATORS_PATH: process.env.FIREBASE_EMULATORS_PATH || join(cache, "emulators"),
    FIREBASE_CLI_DISABLE_UPDATE_CHECK: "true",
  };
  delete env.FIREBASE_AUTH_EMULATOR_HOST;
  delete env.FIRESTORE_EMULATOR_HOST;

  const launcher = join(root, "node_modules", "firebase-tools", "lib", "bin", "firebase.js");
  const jar = process.env.LASTBITE_CLOUD_FIRESTORE_JAR;
  const emulation = [start(process.execPath, [
    launcher, "emulators:start", "--project", project, "--only", jar ? "auth" : "auth,firestore",
  ], env)];
  if (jar) {
    // The Google Cloud CLI distribution also ships the Firestore emulator.
    const java = env.JAVA_HOME ? join(env.JAVA_HOME, "bin", "java") : "java";
    emulation.push(start(java, [
      "-cp", jar, "com.google.cloud.datastore.emulator.firestore.CloudFirestore",
      "--host", firestore.host, "--port", String(firestore.port),
      "--project_id", project, "--single_project_mode", "true", "--rules", "firestore.rules",
    ], env));
  }
  const emulatorExited = Promise.race(emulation.map(async ({ done }) => {
    const status = await done;
    throw new Error(`An emulator stopped with status ${status}.`);
  }));

  const exercise = async () => {
    await Promise.all([
      waitFor(`http://${authHost}/emulator/v1/projects/${project}/config`),
      waitFor(`http://${firestoreHost}/`),
    ]);
    const appEnv = { ...env, FIREBASE_AUTH_EMULATOR_HOST: authHost, FIRESTORE_EMULATOR_HOST: firestoreHost };
    await run(npm, ["run", "build", "-w", "@lastbite/contracts"], appEnv);
    await run(npm, ["run", "seed:demo", "-w", "@lastbite/api"], appEnv);
    if (mode === "dev") {
      await run(npm, ["run", "dev:services"], appEnv);
    } else {
      await run(npm, ["run", "test", "-w", "@lastbite/api"], appEnv);
      await run(process.execPath, [join(root, "node_modules", "@playwright", "test", "cli.js"), "test"], appEnv);
    }
  };

  await Promise.race([exercise(), emulatorExited]);
}

process.once("SIGINT", interrupt);
process.once("SIGTERM", interrupt);

try {
  await main();
} catch (error) {
  if (!interrupted) console.error(error.message);
  process.exitCode = interrupted ? 130 : 1;
} finally {
  abort.abort();
  for (const job of jobs.toReversed()) stop(job);
  const closed = Promise.allSettled(jobs.map((job) => job.done));
  await Promise.race([closed, delay(5000, undefined, { ref: false })]);
  for (const job of jobs) {
    if (job.child.exitCode === null && job.child.signalCode === null) stop(job, "SIGKILL");
  }
}
