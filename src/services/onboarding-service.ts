import { API } from "@/constants/api";
import { authStorage } from "@/services/auth-storage";

export type Mood = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  artistCount: number;
};

export type Artist = {
  id: string;
  name: string;
  imageUrl: string | null;
  slug?: string;
  bio?: string | null;
  genres?: { id: string; name: string; slug: string }[];
  moods?: { id: string; name: string; slug: string }[];
};

export type OnboardingPreferences = {
  selectedMood: string;
  favoriteArtistIds: string[];
};

export type OnboardingData = OnboardingPreferences & {
  completed: boolean;
};

async function authenticatedRequest(
  url: string,
  method: "GET" | "PUT",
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
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.message || "Something went wrong.");
  }

  return data;
}

export async function getMoodCatalogue(): Promise<Mood[]> {
  const data = await authenticatedRequest(API.catalogue.moods, "GET");
  return data.moods as Mood[];
}

export async function getArtistSpotlight(
  moodSlug: string
): Promise<Artist[]> {
  const url = `${API.artists.spotlight}?mood=${encodeURIComponent(moodSlug)}`;
  const data = await authenticatedRequest(url, "GET");

  return data.artists as Artist[];
}

export async function getOnboarding(): Promise<OnboardingData> {
  const data = await authenticatedRequest(API.onboarding.get, "GET");
  return data.onboarding;
}

export async function saveOnboarding(
  preferences: OnboardingPreferences
) {
  return authenticatedRequest(
    API.onboarding.save,
    "PUT",
    preferences
  );
}
