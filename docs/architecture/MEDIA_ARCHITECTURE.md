# Parking Media Layer Architecture & Pre-Modification Analysis (Gate 3B – Session 3)

## Executive Summary
This document provides the authoritative architectural specification and pre-modification analysis for **Phase 3B – Session 3 (Parking Media Layer)**.
The Parking Media Layer is responsible for extracting all image and photo handling capabilities from `backend/controllers/parking.js` into an authoritative service layer (`backend/services/parkingMedia.service.js`), while preserving 100% byte-for-byte backward compatibility for API payloads, image ordering, image URLs, database schemas, and Cloudinary/Multer configurations.

---

## 1. Media Dependency Graph
```
Controller (backend/controllers/parking.js)
   │
   ▼
Media Service (backend/services/parkingMedia.service.js)
   │
   ├───► Cloudinary Helper (uploadBufferToCloudinary / uploadFilePathToCloudinary)
   │        │
   │        ▼
   │     Cloudinary SDK (cloudinary.uploader.upload_stream / uploader.upload / uploader.destroy)
   │
   ├───► Multer File Processor (req.files buffer/path inspection & fallback URL formatting)
   │
   ▼
Parking Domain Service (backend/services/parking.service.js)
   │
   ▼
Parking Model (backend/models/ParkingSpace.js -> `photos` array)
   │
   ▼
Response (Normalized Image URL array in API response payload)
```

---

## 2. Function Inventory

| Function Name | Purpose | Current File | Future File | Dependencies | Models Used | External APIs |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `uploadBufferToCloudinary` | Uploads an image Buffer from memory storage (`req.files[].buffer`) via upload stream | `controllers/parking.js` | `services/parkingMedia.service.js` | `cloudinary`, `streamifier`, `process.env` | None | Cloudinary API (`upload_stream`) |
| `uploadFilePathToCloudinary` | Uploads an image file from disk path (`req.files[].path`) | `controllers/parking.js` | `services/parkingMedia.service.js` | `cloudinary`, `process.env` | None | Cloudinary API (`upload`) |
| `makePhotoUrlFromFile` | Generates accessible fallback photo URL from multer file object or stored filename | `controllers/parking.js` | `services/parkingMedia.service.js` | `req.protocol`, `req.get('host')` | None | None |
| `makePhotoUrlFromString` | Normalizes stored relative photo path string to absolute HTTP URL | `controllers/parking.js` | `services/parkingMedia.service.js` | `req.protocol`, `req.get('host')` | None | None |
| `processUploadedPhotos` | Orchestrates upload of `req.files` array (buffers/paths/fallbacks) and returns array of URL strings | Inline loops in `controllers/parking.js` | `services/parkingMedia.service.js` | `uploadBufferToCloudinary`, `uploadFilePathToCloudinary`, `makePhotoUrlFromFile`, `fs` | None | Cloudinary API |
| `deletePhotoFromCloudinary` | Extracts `public_id` from Cloudinary URL and removes remote image asset | None (New Lifecycle Method) | `services/parkingMedia.service.js` | `cloudinary` | None | Cloudinary API (`destroy`) |
| `deleteParkingSpaceMedia` | Performs Cloudinary cleanup for all photos in a deleted parking space | None (New Lifecycle Method) | `services/parkingMedia.service.js` | `deletePhotoFromCloudinary` | None | Cloudinary API |

---

## 3. Upload Flow

```
HTTP POST /api/parking (or PUT /api/parking/:id)
   │
   ▼
Multer Middleware (`upload.array('photos', 5)`)
   ├── Validate MIME type (`^image\/`)
   ├── Enforce fileSize limit (5MB per file)
   └── Store in memory storage (`req.files[].buffer`)
   │
   ▼
Controller Delegate (`registerParkingSpace` / `updateParkingSpace`)
   │
   ▼
Media Service (`parkingMediaService.processUploadedPhotos(req)`)
   ├── For each `file` in `req.files`:
   │     ├── If `file.buffer`: call `uploadBufferToCloudinary(file.buffer, ...)`
   │     │     └── Return `result.secure_url` or `result.url`
   │     ├── If `file.path`: call `uploadFilePathToCloudinary(file.path, ...)`
   │     │     └── Return URL & clean up temp disk file (`fs.unlinkSync`)
   │     └── Fallback: format `/uploads/${file.filename}` via `makePhotoUrlFromFile`
   │
   ▼
Parking Service (`parkingService.registerParkingSpace` / `updateParkingSpace`)
   ├── Persist photo URL array in MongoDB `ParkingSpace.photos`
   └── Normalize image URLs for response
   │
   ▼
HTTP 201 Created / 200 OK Response JSON
```

---

## 4. Delete Flow

```
HTTP DELETE /api/parking/:id (or Media Deletion Request)
   │
   ▼
Controller Delegate (`deleteParkingSpace`)
   │
   ▼
Parking Service (`parkingService.deleteParkingSpace`)
   ├── Verify owner authorization (`req.user._id === parkingSpace.owner`)
   ├── Perform Soft Delete in MongoDB (`isDeleted: true`, `deletedAt: new Date()`)
   └── Optionally delegate remote asset cleanup to Media Service (`deleteParkingSpaceMedia(parkingSpace.photos)`)
   │
   ▼
Cloudinary Delete (`cloudinary.uploader.destroy(public_id)`)
   │
   ▼
HTTP 200 OK Response JSON (`{ message: 'Parking space removed' }`)
```

---

## 5. Failure Modes

| Failure Mode | Detection | Mitigation & Behavior |
| :--- | :--- | :--- |
| **Upload failure** | Cloudinary SDK returns error or rejects Promise in `upload_stream`/`upload` | Log error (`console.error('Cloudinary upload failed...')`), skip broken item, preserve fallback/other valid images. Does not crash request. |
| **Cloudinary timeout** | Stream or network timeout during upload | Promise catch block intercepts timeout; fallback url or subsequent images continue processing. |
| **Invalid image (MIME)** | Multer file filter detects non-image payload | Multer rejects request early with `Error: Only image uploads are allowed`. |
| **Large file (>5MB)** | Multer limits check triggered | Multer returns `413 Payload Too Large` / `MulterError: File too large`. |
| **Missing image** | `req.files` is undefined or empty array (`[]`) | Media service safely returns empty array `[]`; parking space is registered/updated with existing or zero photos. |
| **Duplicate upload** | Same photo submitted multiple times | Cloudinary generates unique `public_id` timestamp suffix (`name + '-' + Date.now()`), avoiding filename collision. |
| **Partial upload failure** | 1 out of N files fails to upload to Cloudinary | Successfully uploaded photos are retained in the array; failed photo falls back to local file URL or is skipped without failing the entire transaction. |

---

## 6. Media Layer Lifecycle & Governance Rules

- **Upload Lifecycle:** All incoming parking space images must be processed exclusively through `parkingMediaService.processUploadedPhotos(req)`.
- **Delete Lifecycle:** Cloudinary image deletions are managed by `parkingMediaService.deletePhotoFromCloudinary` and `deleteParkingSpaceMedia`.
- **Validation:** Enforced at the boundary by Multer (`5MB` max file size, `image/*` MIME type).
- **Storage:** Primary storage in Cloudinary (`process.env.CLOUDINARY_UPLOAD_FOLDER` fallback `'aparkfinder/parking'`); local disk fallback for non-cloudinary uploads (`/uploads/`).
- **100% Backward Compatibility:**
  - Zero changes to image ordering in response arrays.
  - Zero changes to URL formatting or protocol/host prefixing.
  - Zero changes to API response schemas or MongoDB schemas.
