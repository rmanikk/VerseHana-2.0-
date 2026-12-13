import {
  createPulseCommunity,
  createPulsePost,
  createPulseProfile,
  createPulseReply,
  castPulseVote,
  getPulseCommunities,
  getPulseCommunity,
  leavePulseCommunity,
  getPulseFeed,
  getPulseProfile,
  getPulseReplies,
  joinPulseCommunity,
} from "../services/pulse.service.js";

export async function getMyPulseProfile(req, res, next) {
  try {
    const profile = await getPulseProfile(req.user.id);
    return res.status(200).json({ success: true, hasProfile: Boolean(profile), profile });
  } catch (error) {
    next(error);
  }
}

export async function createMyPulseProfile(req, res, next) {
  try {
    const profile = await createPulseProfile(req.user.id, req.body.username);
    return res.status(201).json({ success: true, message: "Pulse profile created successfully.", profile });
  } catch (error) {
    next(error);
  }
}

export async function getFeed(req, res, next) {
  try {
    const posts = await getPulseFeed(
      req.user.id,
      req.query.communityId || null,
      req.query.limit,
      req.query.before || null
    );
    return res.status(200).json({ success: true, posts });
  } catch (error) {
    next(error);
  }
}

export async function createPost(req, res, next) {
  try {
    const post = await createPulsePost(req.user.id, req.body || {});
    return res.status(201).json({ success: true, post });
  } catch (error) {
    next(error);
  }
}

export async function voteOnPost(req, res, next) {
  try {
    const result = await castPulseVote(req.user.id, req.params.postId, req.body?.voteType);
    return res.status(200).json({ success: true, vote: result });
  } catch (error) {
    next(error);
  }
}

export async function listReplies(req, res, next) {
  try {
    const replies = await getPulseReplies(req.user.id, req.params.postId);
    return res.status(200).json({ success: true, replies });
  } catch (error) {
    next(error);
  }
}

export async function addReply(req, res, next) {
  try {
    const reply = await createPulseReply(req.user.id, req.params.postId, req.body || {});
    return res.status(201).json({ success: true, reply });
  } catch (error) {
    next(error);
  }
}

export async function listCommunities(req, res, next) {
  try {
    const communities = await getPulseCommunities(req.user.id);
    return res.status(200).json({ success: true, communities });
  } catch (error) {
    next(error);
  }
}

export async function addCommunity(req, res, next) {
  try {
    const community = await createPulseCommunity(req.user.id, req.body || {});
    return res.status(201).json({ success: true, community });
  } catch (error) {
    next(error);
  }
}

export async function joinCommunity(req, res, next) {
  try {
    const membership = await joinPulseCommunity(req.user.id, req.params.communityId);
    return res.status(200).json({ success: true, membership });
  } catch (error) {
    next(error);
  }
}


export async function getCommunity(req, res, next) {
  try {
    const community = await getPulseCommunity(
      req.user.id,
      req.params.communityId
    );
    return res.status(200).json({ success: true, community });
  } catch (error) {
    next(error);
  }
}

export async function leaveCommunity(req, res, next) {
  try {
    const result = await leavePulseCommunity(
      req.user.id,
      req.params.communityId
    );
    return res.status(200).json({ success: true, membership: result });
  } catch (error) {
    next(error);
  }
}
