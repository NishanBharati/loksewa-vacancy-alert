"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  onAuthStateChanged,
  updateProfile,
  type User,
} from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";
import {
  registerUserAccount,
  reloadAccountEmailVerified,
  resolveIsAdmin,
  sendAccountEmailVerification,
  sendAccountPasswordReset,
  signInUserAccount,
  signInWithGoogleAccount,
  signOutUserAccount,
} from "@/lib/firebase/authService";
import {
  ensureUserDocument,
  getUserProfile,
  syncEmailVerificationStatus,
  updateUserProfileFields,
  type PermittedProfileUpdates,
} from "@/lib/firebase/firestore";
import type { FirestoreUserDoc, UserRole } from "@/types/firestore";

export interface AuthContextValue {
  user: User | null;
  userProfile: FirestoreUserDoc | null;
  role: UserRole;
  loading: boolean;
  isFirebaseReady: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateUserProfile: (updates: PermittedProfileUpdates) => Promise<void>;
  refreshProfile: () => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<FirestoreUserDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isFirebaseReady, setIsFirebaseReady] = useState(false);

  const loadUserAccessAndProfile = useCallback(async (nextUser: User) => {
    const { db } = getFirebaseClient();
    const adminFlag = await resolveIsAdmin(nextUser, db);
    setIsAdmin(adminFlag);

    if (db) {
      try {
        const profile = await ensureUserDocument(db, nextUser);
        setUserProfile(profile);
      } catch {
        setUserProfile(null);
      }
    }
  }, []);

  useEffect(() => {
    const { auth, configured } = getFirebaseClient();
    setIsFirebaseReady(configured);

    if (!configured || !auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);

      if (!nextUser) {
        setIsAdmin(false);
        setUserProfile(null);
        setLoading(false);
        return;
      }

      await loadUserAccessAndProfile(nextUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [loadUserAccessAndProfile]);

  const requireAuthClient = () => {
    const { auth, configured } = getFirebaseClient();
    if (!configured || !auth) {
      throw new Error(
        "Firebase Authentication is not configured yet. Add NEXT_PUBLIC_FIREBASE_* values in frontend/.env.local."
      );
    }
    return auth;
  };

  const signIn = async (email: string, password: string) => {
    const auth = requireAuthClient();
    const signedInUser = await signInUserAccount(auth, email, password);
    await loadUserAccessAndProfile(signedInUser);
  };

  const signInWithGoogle = async () => {
    const auth = requireAuthClient();
    const signedInUser = await signInWithGoogleAccount(auth);
    await loadUserAccessAndProfile(signedInUser);
  };

  const register = async (name: string, email: string, password: string) => {
    const auth = requireAuthClient();
    const { db } = getFirebaseClient();
    const { profile } = await registerUserAccount(auth, db, {
      name,
      email,
      password,
    });
    setUserProfile(profile);
    setIsAdmin(false);
  };

  const resetPassword = async (email: string) => {
    const auth = requireAuthClient();
    await sendAccountPasswordReset(auth, email);
  };

  const signOut = async () => {
    const { auth } = getFirebaseClient();
    await signOutUserAccount(auth);
    setUser(null);
    setUserProfile(null);
    setIsAdmin(false);
  };

  const refreshProfile = useCallback(async () => {
    const { db } = getFirebaseClient();
    if (!user || !db) return;
    const profile = await getUserProfile(db, user.uid);
    if (profile) {
      setUserProfile(profile);
    }
  }, [user]);

  const sendVerificationEmail = async () => {
    if (!user) {
      throw new Error("Sign in before requesting an email verification link.");
    }
    await sendAccountEmailVerification(user);
  };

  const refreshEmailVerification = async (): Promise<boolean> => {
    const { db } = getFirebaseClient();
    if (!user) return false;
    const verified = await reloadAccountEmailVerified(user);
    if (db) {
      await syncEmailVerificationStatus(db, user.uid, verified);
    }
    await refreshProfile();
    return verified;
  };

  const updateUserProfile = async (updates: PermittedProfileUpdates) => {
    const { db } = getFirebaseClient();
    if (!user || !db) {
      throw new Error(
        "You must be signed in with Firebase configured to update your profile."
      );
    }
    await updateUserProfileFields(db, user.uid, updates);
    if (typeof updates.name === "string" && updates.name.trim()) {
      await updateProfile(user, { displayName: updates.name.trim() });
    }
    await refreshProfile();
  };

  const role: UserRole = isAdmin ? "admin" : "user";

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        role,
        loading,
        isFirebaseReady,
        isAdmin,
        signIn,
        signInWithGoogle,
        register,
        resetPassword,
        signOut,
        updateUserProfile,
        refreshProfile,
        sendVerificationEmail,
        refreshEmailVerification,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
