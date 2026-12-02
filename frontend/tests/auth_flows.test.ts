import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCreateUser,
  mockSignIn,
  mockSendReset,
  mockSignOut,
  mockUpdateProfile,
  mockGetDoc,
  mockSetDoc,
  mockDoc,
} = vi.hoisted(() => ({
  mockCreateUser: vi.fn(),
  mockSignIn: vi.fn(),
  mockSendReset: vi.fn(),
  mockSignOut: vi.fn(),
  mockUpdateProfile: vi.fn(),
  mockGetDoc: vi.fn(),
  mockSetDoc: vi.fn(),
  mockDoc: vi.fn((_db: unknown, col: string, id: string) => ({
    path: `${col}/${id}`,
  })),
}));

vi.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: mockCreateUser,
  signInWithEmailAndPassword: mockSignIn,
  sendPasswordResetEmail: mockSendReset,
  signOut: mockSignOut,
  updateProfile: mockUpdateProfile,
  GoogleAuthProvider: vi.fn(),
  signInWithPopup: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: mockDoc,
  getDoc: mockGetDoc,
  getDocs: vi.fn(),
  setDoc: mockSetDoc,
  updateDoc: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
}));

import {
  registerUserAccount,
  resolveIsAdmin,
  sendAccountPasswordReset,
  signInUserAccount,
  signOutUserAccount,
} from "../src/lib/firebase/authService";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

const fakeAuth = {} as Auth;
const fakeDb = {} as Firestore;

describe("Module 3: Authentication & Admin Access Gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registers user, sets displayName, and creates standard user Firestore docs", async () => {
    mockCreateUser.mockResolvedValueOnce({
      user: { uid: "uid-reg-1", email: "ram@example.com", displayName: null },
    });
    mockUpdateProfile.mockResolvedValueOnce(undefined);
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });
    mockSetDoc.mockResolvedValue(undefined);

    const result = await registerUserAccount(fakeAuth, fakeDb, {
      name: "Ram Bahadur",
      email: "ram@example.com",
      password: "Password123!",
    });

    expect(mockCreateUser).toHaveBeenCalledWith(
      fakeAuth,
      "ram@example.com",
      "Password123!"
    );
    expect(mockUpdateProfile).toHaveBeenCalledWith(
      expect.objectContaining({ uid: "uid-reg-1" }),
      { displayName: "Ram Bahadur" }
    );
    expect(result.profile?.role).toBe("user");
    expect(mockSetDoc).toHaveBeenCalledTimes(2);
  });

  it("signs in, resets password, and logs out cleanly", async () => {
    mockSignIn.mockResolvedValueOnce({
      user: { uid: "uid-1", email: "ram@example.com" },
    });
    const signedIn = await signInUserAccount(
      fakeAuth,
      " ram@example.com ",
      "secret123"
    );
    expect(signedIn.uid).toBe("uid-1");
    expect(mockSignIn).toHaveBeenCalledWith(
      fakeAuth,
      "ram@example.com",
      "secret123"
    );

    mockSendReset.mockResolvedValueOnce(undefined);
    await sendAccountPasswordReset(fakeAuth, " ram@example.com ");
    expect(mockSendReset).toHaveBeenCalledWith(fakeAuth, "ram@example.com");

    mockSignOut.mockResolvedValueOnce(undefined);
    await signOutUserAccount(fakeAuth);
    expect(mockSignOut).toHaveBeenCalledWith(fakeAuth);
  });

  it("rejects unauthorized admin access when neither claims nor /admins/{uid} exist", async () => {
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });

    const isAdmin = await resolveIsAdmin(
      {
        uid: "normal-user-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: {} }),
      },
      fakeDb
    );

    expect(isAdmin).toBe(false);
    expect(mockDoc).toHaveBeenCalledWith(fakeDb, "admins", "normal-user-1");
  });

  it("grants admin access when server-issued custom claim admin=true is present", async () => {
    const isAdmin = await resolveIsAdmin(
      {
        uid: "admin-user-1",
        getIdTokenResult: vi.fn().mockResolvedValue({
          claims: { admin: true, role: "admin" },
        }),
      },
      fakeDb
    );

    expect(isAdmin).toBe(true);
    expect(mockGetDoc).not.toHaveBeenCalled();
  });
});
