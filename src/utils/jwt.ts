import jwt, { SignOptions } from "jsonwebtoken";
import { envVars } from "../config/env";

export const generateToken = (payload: any) => {
  return jwt.sign(
    payload,
    process.env.JWT_SECRET as string,
    {
      expiresIn: process.env.JWT_EXPIRES_IN,
    } as SignOptions,
  );
};

export const verifyToken = (token: string) => {
  const verifyToken = jwt.verify(token, envVars.JWT_SECRET);

  return verifyToken;
};
