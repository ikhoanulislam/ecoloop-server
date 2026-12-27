import "../types/express.js";
import type {
  Request,
  Response,
  NextFunction
} from "express";

import type { UserRole } from "../types/auth.js";

export function requireRole(...allowedRoles: UserRole[]) {

  return (
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission"
      });
      return;
    }

    next();
  };
}

