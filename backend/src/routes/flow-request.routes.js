import express from "express";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { submitFlowRequest } from "../controllers/flow-request.controller.js";

const router = express.Router();

router.post("/", authenticateToken, submitFlowRequest);

export default router;
