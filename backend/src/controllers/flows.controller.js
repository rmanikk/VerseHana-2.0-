import { pipeline } from "node:stream/promises";
import { query } from "../config/database.js";
import {
  flowRoot,
  requestPublishedFlow,
  VerseServerIntegrationError,
} from "../services/verseserver.service.js";

const validId = /^[A-Za-z0-9_-]{1,160}$/;
export function publishedFlow(action, schema = {}) {
  return async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const fail = (status, message) =>
      res.status(status).json({ success: false, message });
    const { id, commentId } = req.params;
    const params = schema.query?.safeParse(req.query);
    const input = schema.body?.safeParse(req.body);
    if (
      Object.values(req.params).some((value) => !validId.test(value)) ||
      params?.success === false ||
      input?.success === false
    )
      return fail(400, "Invalid Flow request.");

    const media = action === "/media";
    let path =
      (id ? "/" + id : "") + action + (commentId ? "/" + commentId : "");
    if (params) path += "?" + new URLSearchParams(params.data);
    const range = media && req.get("Range");
    if (media) {
      const ticket = req.get("X-Playback-Ticket");
      if (!ticket) return fail(400, "Missing playback ticket.");
      if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range))
        return res.sendStatus(416);
      path += "?ticket=" + encodeURIComponent(ticket);
    }

    const abort = new AbortController();
    const disconnect = () => {
      if (!res.writableEnded) abort.abort();
    };
    req.once("aborted", disconnect);
    res.once("close", disconnect);
    if (req.aborted || res.destroyed) disconnect();
    const timeout = setTimeout(() => abort.abort(), 20000);
    try {
      const {
        rows: [account],
      } = await query(
        "SELECT id, full_name, username FROM users WHERE id=$1 AND is_active=TRUE",
        [req.user.id],
      );
      if (res.destroyed || req.aborted) return;
      if (!account) return fail(401, "Your account is unavailable.");
      const upstream = await requestPublishedFlow(account, path, {
        method: req.method,
        body: input?.data,
        range,
        signal: abort.signal,
      });
      if (!upstream.ok) {
        await upstream.body?.cancel();
        if (upstream.status === 416) {
          for (const key of ["content-range", "accept-ranges"]) {
            const value = upstream.headers.get(key);
            if (value) res.set(key, value);
          }
          return res.sendStatus(416);
        }
        if (upstream.status === 404)
          return fail(404, "Flow, comment or playback unavailable.");
        if (upstream.status === 400) return fail(400, "Invalid Flow request.");
        return fail(502, "Flow service unavailable.");
      }
      if (media) {
        clearTimeout(timeout);
        res.status(upstream.status);
        for (const key of [
          "content-type",
          "content-length",
          "content-range",
          "accept-ranges",
          "x-view-receipt",
        ]) {
          const value = upstream.headers.get(key);
          if (value) res.set(key, value);
        }
        return await pipeline(upstream.body, res);
      }
      const result = await upstream.json();
      if (!result.success) return fail(502, "Unexpected Flow response.");
      if (action === "/playback") {
        // Keep the signed ticket out of mobile URLs and access logs.
        const url = new URL(
          result.data.playbackUrl,
          "https://relative.invalid",
        );
        const ticket = url.searchParams.get("ticket");
        if (url.pathname !== flowRoot + "/" + id + "/media" || !ticket)
          return fail(502, "Invalid playback response.");
        result.data = {
          ticket,
          expiresInSeconds: result.data.expiresInSeconds,
        };
      }
      res.status(upstream.status).json(result);
    } catch (error) {
      if (req.aborted || res.destroyed || res.writableEnded || res.headersSent)
        return;
      if (error instanceof VerseServerIntegrationError)
        return fail(error.statusCode, error.message);
      return fail(502, "Could not reach Flow service.");
    } finally {
      req.off("aborted", disconnect);
      res.off("close", disconnect);
      clearTimeout(timeout);
    }
  };
}
