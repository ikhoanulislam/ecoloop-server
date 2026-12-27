import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import { uploadCategoryImage } from "./upload.service.js";
import {
  detectImageMime,
  MAX_IMAGE_SIZE
} from "./image-validation.js";

const router = Router();

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp"
]);

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.user!.id,
  message: {
    success: false,
    message: "Too many uploads. Please try again later."
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1,
    fields: 0,
    parts: 2
  }
});

router.post(
  "/category",
  requireAuth,
  requireRole("admin"),
  uploadLimiter,

  (req, res, next) => {
    upload.single("image")(req, res, (error) => {

      if (error) {
        const tooLarge =
          error instanceof multer.MulterError &&
          error.code === "LIMIT_FILE_SIZE";

        res.status(tooLarge ? 413 : 400).json({
          success: false,
          message: tooLarge
            ? "Image must not exceed 3 MB"
            : "Invalid image upload"
        });

        return;
      }

      next();
    });
  },

  async (req, res) => {

    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Image file is required"
      });
      return;
    }

    const detectedMime = detectImageMime(req.file.buffer);

    if (
      !allowedTypes.has(req.file.mimetype) ||
      !detectedMime ||
      detectedMime !== req.file.mimetype
    ) {
      res.status(400).json({
        success: false,
        message: "Only valid JPG, PNG and WebP images are allowed"
      });
      return;
    }

    try {
      const result = await uploadCategoryImage(req.file.buffer);

      res.status(201).json({
        success: true,
        message: "Image uploaded successfully",
        data: {
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes
        }
      });

    } catch {
      res.status(503).json({
        success: false,
        message: "Image upload temporarily unavailable"
      });
    }
  }
);

export default router;
