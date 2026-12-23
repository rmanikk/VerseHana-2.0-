import { API } from "@/constants/api";
import { authStorage } from "./auth-storage";

export const categories = ["GLOBAL", "NEPALI", "HINDI"] as const;
export type Category = (typeof categories)[number];
export type Flow = {
  id: string;
  title: string;
  category: Category;
  description: string | null;
  song: null | { title: string; artists: { artist: { name: string } }[] };
  videoDurationSeconds: number | null;
  publishedAt: string;
  views: number;
  liked: boolean;
  likes: number;
  comments: number;
};
export type Comment = {
  id: string;
  displayName: string;
  body: string;
  mine: boolean;
  createdAt: string;
};
export function credits(flow: Flow) {
  return {
    title: flow.song?.title || flow.title,
    artist: flow.song?.artists.map((a) => a.artist.name).join(", ") || "",
  };
}

const base = API.baseUrl + "/api";
const expired = "Please sign in again to use VerseFlow.";
async function fetchWithTimeout(url: string, options: RequestInit) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort();
  options.signal?.addEventListener("abort", abort);
  const timeout = setTimeout(abort, 30000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch {
    throw Error("Connection interrupted. Please retry.");
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}

const refreshing = new Map<string, Promise<string>>();
async function rotate(token: string) {
  const refreshToken = await authStorage.getRefreshToken();
  if (!refreshToken || (await authStorage.getAccessToken()) !== token)
    throw Error(expired);
  const res = await fetchWithTimeout(API.auth.refresh, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  const data = await res.json();
  if (
    !res.ok ||
    !data.accessToken ||
    !data.refreshToken ||
    (await authStorage.getRefreshToken()) !== refreshToken
  )
    throw Error(expired);
  await authStorage.saveTokens(data.accessToken, data.refreshToken);
  return data.accessToken as string;
}

type Result<T> = { data: T };
export type Page<T> = Result<T[]> & {
  pagination: { page: number; totalPages: number; total: number };
};
async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  let token = await authStorage.getAccessToken();
  if (!token) throw Error(expired);
  const send = () =>
    fetchWithTimeout(base + path, {
      method,
      signal,
      headers: {
        Authorization: "Bearer " + token,
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: JSON.stringify(body),
    });
  let res = await send();
  if (res.status === 401 && !signal?.aborted) {
    const previous = token;
    const renewal =
      refreshing.get(previous) ??
      rotate(previous).finally(() => refreshing.delete(previous));
    refreshing.set(previous, renewal);
    token = await renewal;
    res = await send();
  }
  if (res.status === 401) throw Error(expired);
  const payload = await res.json();
  if (!res.ok || !payload.success)
    throw Error(payload.message || "Could not complete request.");
  return payload;
}

export const flows = {
  list: (category: Category, page: number, signal: AbortSignal) =>
    request<Page<Flow>>(
      "/flows?category=" + category + "&limit=8&page=" + page,
      "GET",
      undefined,
      signal,
    ),
  async one(id: string, signal: AbortSignal) {
    if (typeof id !== "string" || !/^[\w-]{1,160}$/.test(id))
      throw Error("Invalid Flow link.");
    return request<Result<Flow>>("/flows/" + id, "GET", undefined, signal);
  },
  like: (id: string, liked: boolean) =>
    request<Result<Pick<Flow, "liked" | "likes">>>(
      "/flows/" + id + "/like",
      liked ? "PUT" : "DELETE",
    ),
  comments: (id: string, page: number, signal: AbortSignal) =>
    request<Page<Comment>>(
      "/flows/" + id + "/comments?page=" + page,
      "GET",
      undefined,
      signal,
    ),
  post: (id: string, body: string) =>
    request<Result<Comment>>("/flows/" + id + "/comments", "POST", { body }),
  remove: (id: string, comment: string) =>
    request("/flows/" + id + "/comments/" + comment, "DELETE"),
  submit: (input: {
    title: string;
    artist: string;
    category: Category;
    youtubeUrl: string;
    message: string;
  }) => request("/flow-requests", "POST", input),
  view: (id: string, receipt: string, watchedSeconds: number) =>
    request("/flows/" + id + "/views", "POST", { receipt, watchedSeconds }),
  async playback(id: string, signal: AbortSignal) {
    const started = Date.now();
    const { data } = await request<
      Result<{ ticket: string; expiresInSeconds: number }>
    >("/flows/" + id + "/playback", "POST", undefined, signal);
    const token = await authStorage.getAccessToken();
    if (!token) throw Error(expired);
    const source = {
      uri: base + "/flows/" + id + "/media",
      headers: {
        Authorization: "Bearer " + token,
        "X-Playback-Ticket": data.ticket,
      },
    };
    // Native VideoView does not expose response headers. Keep the receipt
    // from the first byte of the same authenticated stream across later ranges.
    const probe = await fetchWithTimeout(source.uri, {
      headers: { ...source.headers, Range: "bytes=0-0" },
      signal,
    });
    const receipt = probe.headers.get("x-view-receipt");
    if (probe.status !== 206 || !receipt)
      throw Error(probe.status === 401 ? expired : "Unable to start video.");
    return {
      source,
      receipt,
      expires: started + data.expiresInSeconds * 1000,
    };
  },
};
export function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Connection failed. Please retry.";
}
