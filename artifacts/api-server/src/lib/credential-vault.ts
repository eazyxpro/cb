import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import type { ExnessCredentials } from "./exness";
import type { Mt5StoredConnection } from "./metaapi";

export interface EncryptedExnessCredentials {
  version: 1;
  iv: string;
  tag: string;
  ciphertext: string;
}

export type EncryptedPayload = EncryptedExnessCredentials;

function getEncryptionKey(userId: string): Buffer {
  const secret = process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error("Clerk server configuration is missing.");
  return Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(secret, "utf8"),
      Buffer.from("cb-exness-credentials:v1", "utf8"),
      Buffer.from(userId, "utf8"),
      32,
    ),
  );
}

export function encryptExnessCredentials(
  userId: string,
  credentials: ExnessCredentials,
): EncryptedExnessCredentials {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(userId), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(credentials), "utf8"),
    cipher.final(),
  ]);

  return {
    version: 1,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
  };
}

export function decryptExnessCredentials(
  userId: string,
  encrypted: EncryptedExnessCredentials,
): ExnessCredentials {
  if (
    encrypted.version !== 1 ||
    typeof encrypted.iv !== "string" ||
    typeof encrypted.tag !== "string" ||
    typeof encrypted.ciphertext !== "string"
  ) {
    throw new Error("Stored Exness connection needs to be reconnected.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(userId),
    Buffer.from(encrypted.iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const value = JSON.parse(plaintext) as ExnessCredentials;
  if (
    !value ||
    typeof value.apiKeyId !== "string" ||
    typeof value.privateKey !== "string" ||
    typeof value.accountId !== "string" ||
    typeof value.gatewayHost !== "string" ||
    typeof value.accessPoint !== "string"
  ) {
    throw new Error("Stored Exness connection needs to be reconnected.");
  }
  return value;
}

export function encryptMt5Connection(
  userId: string,
  connection: Mt5StoredConnection,
): EncryptedPayload {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(userId), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(connection), "utf8"),
    cipher.final(),
  ]);

  return {
    version: 1,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
  };
}

export function decryptMt5Connection(
  userId: string,
  encrypted: EncryptedPayload,
): Mt5StoredConnection {
  if (
    encrypted.version !== 1 ||
    typeof encrypted.iv !== "string" ||
    typeof encrypted.tag !== "string" ||
    typeof encrypted.ciphertext !== "string"
  ) {
    throw new Error("Stored MT5 connection needs to be reconnected.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(userId),
    Buffer.from(encrypted.iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const value = JSON.parse(plaintext) as Mt5StoredConnection;
  if (
    !value ||
    value.provider !== "metaapi" ||
    typeof value.metaApiAccountId !== "string" ||
    typeof value.region !== "string" ||
    typeof value.server !== "string"
  ) {
    throw new Error("Stored MT5 connection needs to be reconnected.");
  }
  return value;
}
