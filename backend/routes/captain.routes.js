import express from 'express'
import { getCaptainParkingSpaces, hireCaptain } from "../controllers/captain.controller.js";
import { upload } from "../middleware/upload.js";
import { protect } from '../middleware/auth.js';

const router =  express.Router()
router.post(
  "/hire-captain",
  upload.fields([
    { name: "panImage", maxCount: 1 },
    { name: "aadhaarImage", maxCount: 1 },
    { name: "selfPhoto", maxCount: 1 },
  ]),
  hireCaptain
);
router.get( "/hired-captain/captains-data",protect,getCaptainParkingSpaces);


export default router