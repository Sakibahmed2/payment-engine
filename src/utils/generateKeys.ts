import crypto from "crypto";

const randomHex = (bytes: number): string => {
  return crypto.randomBytes(bytes).toString("hex");
};

export const generateClientKey = (): string => {
  return `ck_${randomHex(16)}`;
};

export const generateSecretKey = (): string => {
  return `sk_${randomHex(32)}`;
};

export const generateProjectId = (): string => {
  return `proj_${randomHex(12)}`;
};

export const hashSecretKey = (raw: string): string => {
  return crypto.createHash("sha256").update(raw).digest("hex");
};

export const verifySecretKey = (raw: string, hash: string): boolean => {
  const rawHash = Buffer.from(
    crypto.createHash("sha256").update(raw).digest("hex"),
  );
  const storedHash = Buffer.from(hash);

  if (rawHash.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(rawHash, storedHash);
};
