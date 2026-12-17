import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const KEY_ENV = "PAYMENT_ENCRYPTION_KEY";

function getKey(): Buffer {
  const k = process.env[KEY_ENV];
  if (!k) throw new Error(`${KEY_ENV} env var is missing`);
  const buf = Buffer.from(k, "base64");
  if (buf.length !== 32) throw new Error(`${KEY_ENV} must be 32 bytes (base64)`);
  return buf;
}

/** Encrypt a JSON-serialisable string. Returns "iv:tag:ciphertext" in hex. */
export async function encryptCreds(plaintext: string): Promise<string> {
  const key = getKey();
  const iv = randomBytes(12); // 96-bit IV for AES-GCM
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

/** Decrypt a value produced by encryptCreds. */
export async function decryptCreds(ciphertext: string): Promise<string> {
  const key = getKey();
  const parts = ciphertext.split(":");
  if (parts.length !== 3) throw new Error("Invalid ciphertext format");
  const [ivHex, tagHex, encHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const enc = Buffer.from(encHex, "hex");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(enc), decipher.final()]);
  return dec.toString("utf8");
}

