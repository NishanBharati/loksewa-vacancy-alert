import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const WORKER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = path.resolve(WORKER_ROOT, "..");

function resolveServiceAccountPath(rawPath) {
  if (path.isAbsolute(rawPath)) return rawPath;
  const candidates = [
    path.resolve(process.cwd(), rawPath),
    path.resolve(REPO_ROOT, "backend", rawPath),
    path.resolve(REPO_ROOT, rawPath),
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

export function initFirestoreAdmin(config) {
  if (getApps().length > 0) {
    return getFirestore();
  }

  let serviceAccount = null;
  if (config.firebaseServiceAccountJson) {
    serviceAccount = JSON.parse(config.firebaseServiceAccountJson);
  } else if (config.firebaseServiceAccountPath) {
    const resolved = resolveServiceAccountPath(config.firebaseServiceAccountPath);
    if (fs.existsSync(resolved)) {
      serviceAccount = JSON.parse(fs.readFileSync(resolved, "utf8"));
    }
  }

  if (serviceAccount) {
    initializeApp({
      credential: cert(serviceAccount),
      projectId: config.firebaseProjectId || serviceAccount.project_id,
    });
  } else if (config.firebaseProjectId) {
    initializeApp({ projectId: config.firebaseProjectId });
  } else {
    throw new Error(
      "Missing Firebase Admin credentials (set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_PATH)."
    );
  }

  return getFirestore();
}
