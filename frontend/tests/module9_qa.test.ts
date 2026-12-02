import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockDoc,
  mockGetDoc,
  mockSetDoc,
  mockUpdateDoc,
} = vi.hoisted(() => ({
  mockDoc: vi.fn((_db: unknown, col: string, id: string) => ({
    path: `${col}/${id}`,
    col,
    id,
  })),
  mockGetDoc: vi.fn(),
  mockSetDoc: vi.fn(),
  mockUpdateDoc: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: mockDoc,
  getDoc: mockGetDoc,
  getDocs: vi.fn(),
  setDoc: mockSetDoc,
  updateDoc: mockUpdateDoc,
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
}));

import {
  DEFAULT_USER_PREFERENCES,
  saveUserPreferences,
  unsubscribeUserAlerts,
} from "../src/lib/firebase/firestore";
import { clearVacancyDataCache } from "../src/lib/vacancies/useVacancyData";
import type { Firestore } from "firebase/firestore";

const fakeDb = {} as Firestore;

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe("Module 9: Frontend unsubscribe, cache, and secret hygiene", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearVacancyDataCache();
  });

  it("saveUserPreferences sets isActive=false when both channels are disabled", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, data: () => ({ createdAt: "2026-01-01" }) });
    mockUpdateDoc.mockResolvedValue(undefined);
    mockSetDoc.mockResolvedValue(undefined);

    await saveUserPreferences(
      fakeDb,
      { uid: "user-1", email: "user@example.com", displayName: "User One" },
      {
        ...DEFAULT_USER_PREFERENCES,
        telegram_enabled: false,
        email_digest_enabled: false,
      }
    );

    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    const subPayload = mockSetDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(subPayload.isActive).toBe(false);
    expect(subPayload.telegramEnabled).toBe(false);
  });

  it("unsubscribeUserAlerts disables Telegram and deactivates subscription doc", async () => {
    mockUpdateDoc.mockResolvedValue(undefined);
    mockSetDoc.mockResolvedValue(undefined);

    await unsubscribeUserAlerts(fakeDb, {
      uid: "user-9",
      email: "reader@example.com",
      displayName: "Reader Nine",
    });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "users/user-9" }),
      expect.objectContaining({ telegramEnabled: false })
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "subscriptions/user-9" }),
      expect.objectContaining({
        isActive: false,
        telegramEnabled: false,
        emailDigestEnabled: false,
      }),
      { merge: true }
    );
  });

  it("frontend/src never references backend-only secrets or private keys", () => {
    const srcRoot = resolve(__dirname, "../src");
    const files = walkFiles(srcRoot);
    const forbidden = [
      "FIREBASE_SERVICE_ACCOUNT",
      "TELEGRAM_BOT_TOKEN",
      "BEGIN PRIVATE KEY",
    ];
    for (const file of files) {
      const content = readFileSync(file, "utf-8");
      for (const marker of forbidden) {
        expect(content).not.toContain(marker);
      }
    }
  });
});
