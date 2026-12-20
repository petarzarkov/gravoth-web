import { createPrivateKey } from 'node:crypto';

/**
 * A Google Cloud service account's JSON key, the parts the Play Developer API's sign-in needs: who it is, its private
 * key (PEM, PKCS#8) and where it trades a signed assertion for an access token. The key's other fields are ignored.
 */
export interface ServiceAccount {
  readonly clientEmail: string;
  readonly privateKey: string;
  /** Google's token endpoint (`https://oauth2.googleapis.com/token`, the key's `token_uri`). */
  readonly tokenUri: string;
  /** The key's id (`private_key_id`), sent as the assertion's `kid` when there is one. */
  readonly keyId: string | undefined;
}

export const GOOGLE_TOKEN_URI = 'https://oauth2.googleapis.com/token';

/**
 * The key's JSON, or its base64 (one line, which suits an `.env` line), read into a `ServiceAccount`. Throws a message
 * naming `source` and what is missing, never a value from the key.
 */
export const parseServiceAccount = (
  text: string,
  source: string,
): ServiceAccount => {
  const trimmed = text.trim();
  const json = trimmed.startsWith('{')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error(
      `${source}: not a service account's JSON key (nor its base64). Download a JSON key for the service account in Google Cloud (IAM, Service accounts, Keys).`,
    );
  }
  const fields = (parsed ?? {}) as Record<string, unknown>;
  const field = (key: string): string | undefined => {
    const value = fields[key];
    return typeof value === 'string' && value.trim() !== '' ? value : undefined;
  };
  const clientEmail = field('client_email');
  const privateKey = field('private_key');
  const missing = [
    ...(fields['type'] === 'service_account' ? [] : ['type: service_account']),
    ...(clientEmail === undefined ? ['client_email'] : []),
    ...(privateKey === undefined ? ['private_key'] : []),
  ];
  if (
    missing.length > 0 ||
    clientEmail === undefined ||
    privateKey === undefined
  )
    throw new Error(
      `${source}: the service account's JSON key lacks ${missing.join(', ')}. Use the key file Google Cloud downloads, unedited.`,
    );
  try {
    createPrivateKey(privateKey);
  } catch {
    throw new Error(
      `${source}: the service account's private_key is not a PEM private key. Use the key file Google Cloud downloads, unedited.`,
    );
  }
  return {
    clientEmail,
    privateKey,
    tokenUri: field('token_uri') ?? GOOGLE_TOKEN_URI,
    keyId: field('private_key_id'),
  };
};
