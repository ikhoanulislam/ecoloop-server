import assert from "node:assert/strict";
import {
  detectImageMime,
  MAX_IMAGE_SIZE
} from "../src/modules/uploads/image-validation.js";

assert.equal(
  detectImageMime(Buffer.from([255, 216, 255])),
  "image/jpeg"
);

assert.equal(
  detectImageMime(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  ),
  "image/png"
);

assert.equal(
  detectImageMime(Buffer.from("RIFF1234WEBP")),
  "image/webp"
);

assert.equal(
  detectImageMime(Buffer.from("<script>alert(1)</script>")),
  null
);

assert.equal(detectImageMime(Buffer.alloc(0)), null);

assert.equal(MAX_IMAGE_SIZE, 3145728);

console.log("ALL IMAGE SIGNATURE TESTS PASSED");
