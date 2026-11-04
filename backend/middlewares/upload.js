import multer from "multer";
import path from "path";
import crypto from "crypto";
import { validateImageMagicBytes } from "../utils/cryptoHelper.js";

const storage = multer.memoryStorage();

// Initial mime-type check during multipart stream
const fileFilter = (req, file, cb) => {
  if (file && file.mimetype && file.mimetype.startsWith("image/")) {
    cb(null, true);
  } else {
    const error = new Error("Only image files (JPEG, PNG, WebP, GIF) are allowed");
    error.status = 400;
    cb(error, false);
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

/**
 * Middleware that strictly inspects file magic bytes (file signature)
 * to verify true file type regardless of client-supplied mimetype (Issue 6).
 * Also assigns a cryptographically random UUID filename.
 */
export const validateUploadMagicBytes = (req, res, next) => {
  const files = [];
  if (req.file) files.push(req.file);
  if (req.files) {
    if (Array.isArray(req.files)) {
      files.push(...req.files);
    } else if (typeof req.files === 'object') {
      for (const field of Object.values(req.files)) {
        if (Array.isArray(field)) files.push(...field);
      }
    }
  }

  for (const file of files) {
    if (file.buffer && !validateImageMagicBytes(file.buffer)) {
      return res.status(400).json({
        success: false,
        message: `File '${file.originalname || 'upload'}' failed image signature validation. Allowed formats: JPEG, PNG, GIF, WebP.`,
      });
    }
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    file.randomFilename = `${crypto.randomUUID()}${ext}`;
  }
  next();
};
