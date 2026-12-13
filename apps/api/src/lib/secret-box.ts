import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const VERSION = "v1";

export interface SecretBox {
  encrypt(plaintext: string): string;
  decrypt(payload: string): string;
}

/**
 * Encrypts short secrets at rest with AES-256-GCM. The key is derived from a
 * dedicated environment value, falling back to the refresh-token secret so
 * existing deployments keep working while operators can rotate the key.
 */
export function createSecretBox(keyMaterial: string): SecretBox {
  const key = createHash("sha256").update(keyMaterial).digest();

  return {
    encrypt(plaintext) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, key, iv);
      const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();

      return [
        VERSION,
        iv.toString("base64url"),
        tag.toString("base64url"),
        encrypted.toString("base64url"),
      ].join(".");
    },

    decrypt(payload) {
      const [version, iv, tag, encrypted] = payload.split(".");

      if (version !== VERSION || !iv || !tag || !encrypted) {
        throw new Error("The encrypted secret has an unsupported format.");
      }

      const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, "base64url"));

      decipher.setAuthTag(Buffer.from(tag, "base64url"));

      return Buffer.concat([
        decipher.update(Buffer.from(encrypted, "base64url")),
        decipher.final(),
      ]).toString("utf8");
    },
  };
}
