import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

import { getCloudinary } from "../../config/cloudinary.js";
import { WasteUpload } from "./waste-upload.model.js";
import { uploadWasteImage } from "./waste-upload.service.js";

import {
  detectImageMime,
  MAX_IMAGE_SIZE
} from "./image-validation.js";

const router = Router();

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: req => req.user!.id,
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
  "/waste",
  requireAuth,
  requireRole("customer"),
  limiter,

  (req, res, next) => {

    upload.single("image")(req, res, error => {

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

    const detected = detectImageMime(req.file.buffer);

    if (
      !detected ||
      detected !== req.file.mimetype ||
      !["image/jpeg", "image/png", "image/webp"].includes(detected)
    ) {
      res.status(400).json({
        success: false,
        message: "Only valid JPG, PNG and WebP images are allowed"
      });
      return;
    }

    let publicId: string | undefined;

    try {

      const result = await uploadWasteImage(req.file.buffer);

      publicId = result.public_id;

      const record = await WasteUpload.create({
        customerId: req.user!.id,
        publicId: result.public_id,
        url: result.secure_url,
        width: result.width,
        height: result.height,
        bytes: result.bytes
      });

      res.status(201).json({
        success: true,
        message: "Waste image uploaded successfully",
        data: {
          uploadId: record._id,
          url: record.url,
          width: record.width,
          height: record.height,
          bytes: record.bytes
        }
      });

    } catch {

      if (publicId) {
        try {
          await getCloudinary().uploader.destroy(publicId);
        } catch {
          console.error("Waste upload cleanup failed");
        }
      }

      res.status(503).json({
        success: false,
        message: "Waste image upload temporarily unavailable"
      });
    }
  }
);

export default router;
