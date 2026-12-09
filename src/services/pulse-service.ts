import { API } from "@/constants/api";
import { authStorage } from "@/services/auth-storage";

export type PulseProfile = {
  id: string;
  username: string;
  display_name: string;
  created_at: string;
  updated_at: string;
};

export type PulseVoteType = "up" | "down" | null;

export type PulsePost = {
  id: string;
  content: string;
  song_id: string | null;
  flow_id: string | null;
  community_id: string | null;
  upvote_count: number;
  downvote_count: number;
  reply_count: number;
  created_at: string;
  profile_id: string;
  username: string;
  display_name: string;
  community_name: string | null;
  my_vote: PulseVoteType;
};

export type MyPulseProfileResponse = {
  hasProfile: boolean;
  profile: PulseProfile | null;
};

async function authenticatedRequest(
  url: string,
  method: "GET" | "POST" | "PUT",
  body?: unknown
) {
  const accessToken = await authStorage.getAccessToken();

  if (!accessToken) {
    throw new Error("Please log in to continue.");
  }

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.message || "Something went wrong.");
  }

  return data;
}

export async function getMyPulseProfile(): Promise<MyPulseProfileResponse> {
  const data = await authenticatedRequest(API.pulse.profile, "GET");

  return {
    hasProfile: Boolean(data.hasProfile),
    profile: data.profile ?? null,
  };
}

export async function createPulseProfile(
  username: string
): Promise<PulseProfile> {
  const data = await authenticatedRequest(
    API.pulse.profile,
    "POST",
    { username }
  );

  return data.profile as PulseProfile;
}

export async function createPulsePost(content: string): Promise<PulsePost> {
  const data = await authenticatedRequest(
    API.pulse.posts,
    "POST",
    { content }
  );

  return data.post as PulsePost;
}

export async function getPulseFeed(): Promise<PulsePost[]> {
  const data = await authenticatedRequest(API.pulse.feed, "GET");
  return data.posts as PulsePost[];
}

export async function castPulseVote(
  postId: string,
  voteType: "up" | "down"
): Promise<{
  id: string;
  upvote_count: number;
  downvote_count: number;
  my_vote: PulseVoteType;
}> {
  const data = await authenticatedRequest(
    API.pulse.vote(postId),
    "PUT",
    { voteType }
  );

  return data.vote;
}


export type PulseReply = {
  id: string;
  post_id: string;
  parent_reply_id: string | null;
  content: string;
  created_at: string;
  profile_id?: string;
  username: string;
  display_name: string;
};

export async function getPulseReplies(
  postId: string
): Promise<PulseReply[]> {
  const data = await authenticatedRequest(
    API.pulse.replies(postId),
    "GET"
  );

  return data.replies as PulseReply[];
}

export async function createPulseReply(
  postId: string,
  content: string,
  parentReplyId?: string | null
): Promise<PulseReply> {
  const data = await authenticatedRequest(
    API.pulse.replies(postId),
    "POST",
    {
      content,
      ...(parentReplyId ? { parentReplyId } : {}),
    }
  );

  return data.reply as PulseReply;
}
