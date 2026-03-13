import crypto from "crypto";

const deriveKeyFromString = (value: string): Buffer =>
  crypto.createHash("sha256").update(value, "utf8").digest();

const getKey = (): Buffer | null => {
  const explicit =
    process.env.PROJECT_SECRET_ENCRYPTION_KEY ||
    process.env.SECRET_ENCRYPTION_KEY;

  if (explicit && explicit.trim()) {
    const raw = explicit.trim();

    // Accept 64-char hex
    const isHex = /^[0-9a-fA-F]+$/.test(raw);
    if (isHex && raw.length === 64) {
      return Buffer.from(raw, "hex");
    }

    // Accept base64 (will be hashed if not 32 bytes)
    try {
      const buf = Buffer.from(raw, "base64");
      if (buf.length === 32) return buf;
      return crypto.createHash("sha256").update(buf).digest();
    } catch {
      return deriveKeyFromString(raw);
    }
  }

  const fallback = process.env.JWT_SECRET || process.env.SESSION_SECRET;
  if (fallback && fallback.trim()) return deriveKeyFromString(fallback.trim());

  return null;
};

export const encryptProjectSecret = (plain: string): string | null => {
  const key = getKey();
  if (!key) return null;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const ciphertext = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return [
    "v1",
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
};

export const decryptProjectSecret = (encoded: string): string | null => {
  const key = getKey();
  if (!key) return null;

  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") return null;

  const iv = Buffer.from(parts[1], "base64");
  const tag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plain.toString("utf8");
};
