export interface FirebasePublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId: string;
}

const REQUIRED_ENV_KEYS = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
  "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
] as const;

/**
 * Reads public Firebase Web SDK configuration from environment variables.
 * Never embeds real secrets or Admin SDK credentials in client bundles.
 */
export function getFirebasePublicConfig(
  env: Record<string, string | undefined> = process.env
): { config: FirebasePublicConfig | null; missingKeys: string[] } {
  const missingKeys = REQUIRED_ENV_KEYS.filter((key) => !env[key]?.trim());

  if (missingKeys.length > 0) {
    return { config: null, missingKeys: [...missingKeys] };
  }

  return {
    config: {
      apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY!.trim(),
      authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!.trim(),
      projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!.trim(),
      appId: env.NEXT_PUBLIC_FIREBASE_APP_ID!.trim(),
      messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!.trim(),
    },
    missingKeys: [],
  };
}
