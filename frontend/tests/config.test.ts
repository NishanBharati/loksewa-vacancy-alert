import { describe, expect, it } from "vitest";
import { getFirebasePublicConfig } from "../src/lib/firebase/config";

describe("getFirebasePublicConfig", () => {
  it("reports missing keys when environment is empty", () => {
    const result = getFirebasePublicConfig({});
    expect(result.config).toBeNull();
    expect(result.missingKeys).toHaveLength(5);
  });

  it("parses valid public config without throwing", () => {
    const result = getFirebasePublicConfig({
      NEXT_PUBLIC_FIREBASE_API_KEY: "test-key",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "test.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "test-project",
      NEXT_PUBLIC_FIREBASE_APP_ID: "1:123:web:abc",
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123",
    });

    expect(result.missingKeys).toEqual([]);
    expect(result.config?.projectId).toBe("test-project");
  });
});
