import { Router } from "express";

import { RecyclingCenter } from "./recycling-center.model.js";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

const router = Router();

router.use(requireAuth, requireRole("operator"));

router.get("/", async (_req, res) => {
  const centers = await RecyclingCenter.find({
    active: true
  })
    .select("name city address contact")
    .sort({ city: 1, name: 1, _id: 1 })
    .lean();

  return res.json({
    success: true,
    data: centers
  });
});

export default router;
