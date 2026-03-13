import jwt, { SignOptions } from "jsonwebtoken";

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
  const verifyToken = jwt.verify(token, process.env.JWT_SECRET as string);

  return verifyToken;
};
