import { NextFunction, Request, Response } from "express";
import type { Session, SessionData } from "express-session";

declare module "express-session" {
  interface SessionData {
    admin?: {
      userId: string;
      name: string;
      email: string;
      role: "admin" | "super_admin" | "user";
      usersType?: string;
      projects?: Array<{ id: string; name?: string }>;
      accessToken?: string;
      refreshToken?: string;
    };
  }
}

declare global {
  namespace Express {
    interface Request {
      session: Session & Partial<SessionData>;
    }
  }
}

export const sessionAuth = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (req.session && req.session.admin) {
    return next();
  }
  res.redirect("/login");
};

export const superAdminOnly = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (req.session?.admin?.role === "super_admin") {
    return next();
  }
  res.status(403).render("pages/error", {
    title: "Forbidden",
    errorCode: 403,
    errorMessage: "You do not have permission to access this resource.",
    admin: req.session?.admin,
  });
};
