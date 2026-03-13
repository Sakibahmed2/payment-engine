import crypto from "crypto";
import bcrypt from "bcryptjs";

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

export const hashSecretKey = (secretKey: string): string => {
  const hashedKey = bcrypt.hashSync(secretKey, 12);
  return hashedKey;
};

export const verifySecretKey = (
  secretKey: string,
  hashedKey: string,
): boolean => {
  const verifiedKey = bcrypt.compareSync(secretKey, hashedKey);
  return verifiedKey;
};
