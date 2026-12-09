import express from "express";

import {
  addCommunity,
  addReply,
  createMyPulseProfile,
  createPost,
  getFeed,
  getMyPulseProfile,
  joinCommunity,
  listCommunities,
  listReplies,
  voteOnPost,
} from "../controllers/pulse.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/profile", getMyPulseProfile);
router.post("/profile", createMyPulseProfile);

router.get("/feed", getFeed);
router.post("/posts", createPost);
router.put("/posts/:postId/vote", voteOnPost);
router.get("/posts/:postId/replies", listReplies);
router.post("/posts/:postId/replies", addReply);

router.get("/communities", listCommunities);
router.post("/communities", addCommunity);
router.post("/communities/:communityId/join", joinCommunity);

export default router;
