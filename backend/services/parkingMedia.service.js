// backend/services/parkingMedia.service.js
// -----------------------------------------------------------------------------
// Authoritative Media Service Layer for Parking Domain (Session 3: Parking Media Layer)
// Restructuring Plan: Phase 3B – Parking Domain
// Governed by: Gate 3B Execution Rules (100% API & Behavior Compatibility)
// -----------------------------------------------------------------------------

import cloudinary from '../config/cloudinary.js';
import streamifier from 'streamifier';
import fs from 'fs';
import { logger } from '../utils/logger.js';

/**
 * Helper to make accessible photo URL from multer file object or stored filename.
 */
export function makePhotoUrlFromFile(req, file) {
  if (file.path) {
    if (typeof file.path === 'string' && (file.path.startsWith('/') || file.path.startsWith('http'))) {
      if (file.path.includes('/uploads/') && !file.path.startsWith('/mnt')) {
        return file.path.startsWith('http') ? file.path : `${req.protocol}://${req.get('host')}${file.path}`;
      }
    }
  }

  if (file.filename) {
    return `${req.protocol}://${req.get('host')}/uploads/${file.filename}`;
  }

  if (file.path) {
    const parts = file.path.split(/[\\/]/);
    const filename = parts[parts.length - 1];
    return `${req.protocol}://${req.get('host')}/uploads/${filename}`;
  }

  return null;
}

/**
 * Helper to normalize stored photo string to absolute HTTP URL.
 */
export function makePhotoUrlFromString(req, photoStr) {
  if (!photoStr) return photoStr;
  if (photoStr.startsWith('http://') || photoStr.startsWith('https://')) return photoStr;
  if (photoStr.startsWith('/')) {
    return `${req.protocol}://${req.get('host')}${photoStr}`;
  }
  return `${req.protocol}://${req.get('host')}/uploads/${photoStr}`;
}

/**
 * Upload Buffer to Cloudinary
 */
export function uploadBufferToCloudinary(buffer, originalName, folder) {
  return new Promise((resolve, reject) => {
    if (!buffer) {
      return reject(new Error('No image buffer provided for upload'));
    }

    const opts = {
      folder: folder || process.env.CLOUDINARY_FOLDER || process.env.CLOUDINARY_UPLOAD_FOLDER || 'parkfinder/parking',
      public_id: originalName ? originalName.replace(/\.[^/.]+$/, '') + '-' + Date.now() : undefined,
      overwrite: false,
      resource_type: 'image',
      transformation: [{ quality: 'auto' }, { fetch_format: 'auto' }],
    };

    const uploadStream = cloudinary.uploader.upload_stream(opts, (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });

    uploadStream.on('error', (err) => reject(err));

    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
}

/**
 * Upload local file path to Cloudinary
 */
export function uploadFilePathToCloudinary(filePath, originalName, folder) {
  return new Promise((resolve, reject) => {
    const opts = {
      folder: folder || process.env.CLOUDINARY_UPLOAD_FOLDER || 'aparkfinder/parking',
      public_id: originalName ? originalName.replace(/\.[^/.]+$/, '') + '-' + Date.now() : undefined,
      overwrite: false,
      resource_type: 'image',
      transformation: [{ quality: 'auto' }, { fetch_format: 'auto' }],
    };

    cloudinary.uploader.upload(filePath, opts, (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });
  });
}

/**
 * Orchestrate upload of req.files array to Cloudinary or fallback URLs.
 * Returns an array of accessible URL strings.
 */
export async function processUploadedPhotos(req) {
  const photos = [];
  if (req.files && req.files.length > 0) {
    for (const file of req.files) {
      if (file.buffer) {
        try {
          const result = await uploadBufferToCloudinary(file.buffer, file.originalname, process.env.CLOUDINARY_UPLOAD_FOLDER);
          if (result?.secure_url) {
            photos.push(result.secure_url);
            continue;
          } else if (result?.url) {
            photos.push(result.url);
            continue;
          }
        } catch (err) {
          logger.error('Cloudinary upload failed for', file.originalname, err);
        }
      }

      if (file.path) {
        try {
          const result = await uploadFilePathToCloudinary(file.path, file.originalname, process.env.CLOUDINARY_UPLOAD_FOLDER);
          if (result?.secure_url) {
            photos.push(result.secure_url);
            try { fs.unlinkSync(file.path); } catch { }
            continue;
          } else if (result?.url) {
            photos.push(result.url);
            try { fs.unlinkSync(file.path); } catch { }
            continue;
          }
        } catch (err) {
          logger.error('Cloudinary upload from path failed:', err);
        }
      }

      const url = makePhotoUrlFromFile(req, file);
      if (url) photos.push(url);
      else if (file.filename) photos.push(`/uploads/${file.filename}`);
      else if (file.path) photos.push(file.path);
    }
  }
  return photos;
}

/**
 * Delete a photo asset from Cloudinary given its URL or public_id.
 */
export async function deletePhotoFromCloudinary(photoUrlOrPublicId) {
  if (!photoUrlOrPublicId || typeof photoUrlOrPublicId !== 'string') return null;
  
  let publicId = photoUrlOrPublicId;
  if (photoUrlOrPublicId.includes('cloudinary.com')) {
    const parts = photoUrlOrPublicId.split('/');
    const uploadIdx = parts.indexOf('upload');
    if (uploadIdx !== -1 && parts.length > uploadIdx + 1) {
      // slice after upload and version if present
      let afterUpload = parts.slice(uploadIdx + 1);
      if (afterUpload[0] && /^v\d+$/.test(afterUpload[0])) {
        afterUpload = afterUpload.slice(1);
      }
      publicId = afterUpload.join('/').replace(/\.[^/.]+$/, '');
    }
  }

  try {
    const res = await cloudinary.uploader.destroy(publicId);
    return res;
  } catch (err) {
    logger.error('Error deleting image from Cloudinary:', err.message);
    return null;
  }
}

/**
 * Delete all Cloudinary-hosted photos associated with a parking space.
 */
export async function deleteParkingSpaceMedia(photos) {
  if (!Array.isArray(photos) || photos.length === 0) return [];
  const results = await Promise.all(
    photos.map(p => deletePhotoFromCloudinary(p))
  );
  return results;
}

/**
 * Helper to normalize photo URLs for API response consistency.
 */
export function normalizePhotoUrls(photos, protocol, host) {
  if (!Array.isArray(photos)) return photos;
  return photos.map(p =>
    p?.startsWith('http')
      ? p
      : p?.startsWith('/')
        ? `${protocol}://${host}${p}`
        : `${protocol}://${host}/uploads/${p}`
  );
}

export default {
  makePhotoUrlFromFile,
  makePhotoUrlFromString,
  uploadBufferToCloudinary,
  uploadFilePathToCloudinary,
  processUploadedPhotos,
  deletePhotoFromCloudinary,
  deleteParkingSpaceMedia,
  normalizePhotoUrls,
};
