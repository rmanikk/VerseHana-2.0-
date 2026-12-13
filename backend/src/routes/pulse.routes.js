import express from "express";

import {
  addCommunity,
  addReply,
  createMyPulseProfile,
  createPost,
  getFeed,
  getCommunity,
  leaveCommunity,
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
router.get("/communities/:communityId", getCommunity);
router.post("/communities/:communityId/join", joinCommunity);
router.delete("/communities/:communityId/leave", leaveCommunity);

export default router;
