import { NextFunction, Request, Response } from "express";
import AppError from "../../app/ErrorHalper/AppError";
import { verifyToken } from "../utils/jwt";
import { USER_ROLE } from "../modules/user/user.interface";

type AuthenticatedUser = {
  userId: string;
  email: string;
  role: USER_ROLE;
};

const isValidRole = (role: unknown): role is USER_ROLE => {
  return Object.values(USER_ROLE).includes(role as USER_ROLE);
};

const getAuthUserFromSession = (req: Request): AuthenticatedUser | null => {
  const sessionAdmin = req.session?.admin;
  if (!sessionAdmin || !isValidRole(sessionAdmin.role)) return null;

  return {
    userId: sessionAdmin.userId,
    email: sessionAdmin.email,
    role: sessionAdmin.role,
  };
};

const getAuthUserFromToken = (token: string): AuthenticatedUser => {
  const decoded = verifyToken(token) as any;
  const role = decoded?.role;

  if (!decoded?.userId || !decoded?.email || !isValidRole(role)) {
    throw new AppError(401, "Unauthorized! Invalid token payload.");
  }

  return {
    userId: String(decoded.userId),
    email: String(decoded.email),
    role,
  };
};

export const adminAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader) {
      // Support both "Bearer <token>" and raw token
      const token = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : authHeader;
      (req as any).admin = getAuthUserFromToken(token);
      return next();
    }

    const sessionUser = getAuthUserFromSession(req);
    if (!sessionUser) {
      throw new AppError(401, "Unauthorized! No valid authentication found.");
    }

    (req as any).admin = sessionUser;

    next();
  } catch (err: any) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, "Unauthorized! Invalid or expired token."));
  }
};

export const authorizeRoles =
  (...roles: USER_ROLE[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    const authUser = (req as any).admin as AuthenticatedUser | undefined;

    if (!authUser) {
      return next(new AppError(401, "Unauthorized!"));
    }

    if (!roles.includes(authUser.role)) {
      return next(new AppError(403, "Forbidden! You do not have permission."));
    }

    next();
  };
