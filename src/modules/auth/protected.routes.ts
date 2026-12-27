import "../../types/express.js";
import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

const router = Router();

router.get("/me", requireAuth, (req, res) => {
  res.json({
    success: true,
    user: req.user
  });
});

router.get(
  "/customer",
  requireAuth,
  requireRole("customer"),
  (req, res) => {
    res.json({
      success: true,
      message: "Customer access granted",
      user: req.user
    });
  }
);

router.get(
  "/operator",
  requireAuth,
  requireRole("operator"),
  (req, res) => {
    res.json({
      success: true,
      message: "Operator access granted",
      user: req.user
    });
  }
);

router.get(
  "/admin",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    res.json({
      success: true,
      message: "Admin access granted",
      user: req.user
    });
  }
);

export default router;

