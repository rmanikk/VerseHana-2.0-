import express from "express";

import {
  getMyPulseProfile,
  createMyPulseProfile,
} from "../controllers/pulse.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/profile", getMyPulseProfile);
router.post("/profile", createMyPulseProfile);

export default router;
