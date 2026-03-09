import crypto from "crypto";

export const generateTransactionId = (): string => {
  return `txn_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
};
