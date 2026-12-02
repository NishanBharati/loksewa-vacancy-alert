import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import { doc, getDoc, type Firestore } from "firebase/firestore";
import { ensureUserDocument } from "@/lib/firebase/firestore";
import type { FirestoreUserDoc } from "@/types/firestore";

/**
 * Resolves whether the authenticated user holds server-issued admin privileges.
 * Never trusts client-writable profile fields; only checks custom claims or
 * the server-managed `/admins/{uid}` registry.
 */
export async function resolveIsAdmin(
  user: Pick<User, "uid" | "getIdTokenResult">,
  db: Firestore | null
): Promise<boolean> {
  try {
    const tokenResult = await user.getIdTokenResult();
    if (
      tokenResult.claims?.admin === true ||
      tokenResult.claims?.role === "admin"
    ) {
      return true;
    }
    if (db) {
      const adminSnap = await getDoc(doc(db, "admins", user.uid));
      return adminSnap.exists();
    }
    return false;
  } catch {
    return false;
  }
}

export async function registerUserAccount(
  auth: Auth,
  db: Firestore | null,
  params: { name: string; email: string; password: string }
): Promise<{ user: User; profile: FirestoreUserDoc | null }> {
  const credential = await createUserWithEmailAndPassword(
    auth,
    params.email.trim(),
    params.password
  );
  const trimmedName = params.name.trim();
  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName });
  }

  let profile: FirestoreUserDoc | null = null;
  if (db) {
    profile = await ensureUserDocument(
      db,
      {
        uid: credential.user.uid,
        email: credential.user.email ?? params.email.trim(),
        displayName: trimmedName || credential.user.displayName,
      },
      trimmedName
    );
  }

  return { user: credential.user, profile };
}

export async function signInUserAccount(
  auth: Auth,
  email: string,
  password: string
): Promise<User> {
  const credential = await signInWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  return credential.user;
}

export async function signInWithGoogleAccount(auth: Auth): Promise<User> {
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function sendAccountPasswordReset(
  auth: Auth,
  email: string
): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function sendAccountEmailVerification(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function reloadAccountEmailVerified(user: User): Promise<boolean> {
  await reload(user);
  return Boolean(user.emailVerified);
}

export async function signOutUserAccount(auth: Auth | null): Promise<void> {
  if (auth) {
    await firebaseSignOut(auth);
  }
}
