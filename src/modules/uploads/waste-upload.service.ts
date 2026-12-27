import type { UploadApiResponse } from "cloudinary";
import { getCloudinary } from "../../config/cloudinary.js";

export async function uploadWasteImage(
  buffer: Buffer
): Promise<UploadApiResponse> {

  const cloudinary = getCloudinary();

  return new Promise((resolve, reject) => {

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "ecoloop/waste",
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
        unique_filename: true,
        overwrite: false,
        transformation: [
          {
            width: 1200,
            height: 1200,
            crop: "limit"
          },
          {
            quality: "auto",
            fetch_format: "webp"
          }
        ]
      },
      (error, result) => {

        if (error || !result) {
          reject(new Error("Waste image upload failed"));
          return;
        }

        resolve(result);
      }
    );

    stream.on("error", reject);
    stream.end(buffer);
  });
}
