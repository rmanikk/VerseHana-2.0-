import { API } from "@/constants/api";
import { authStorage } from "@/services/auth-storage";

export type PulseProfile = {
  id: string;
  username: string;
  display_name: string;
  created_at: string;
  updated_at: string;
};

export type MyPulseProfileResponse = {
  hasProfile: boolean;
  profile: PulseProfile | null;
};

async function authenticatedRequest(
  method: "GET" | "POST",
  body?: unknown
) {
  const accessToken = await authStorage.getAccessToken();

  if (!accessToken) {
    throw new Error("Please log in to continue.");
  }

  const response = await fetch(API.pulse.profile, {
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
  const data = await authenticatedRequest("GET");

  return {
    hasProfile: Boolean(data.hasProfile),
    profile: data.profile ?? null,
  };
}

export async function createPulseProfile(
  username: string
): Promise<PulseProfile> {
  const data = await authenticatedRequest("POST", { username });

  return data.profile as PulseProfile;
}
