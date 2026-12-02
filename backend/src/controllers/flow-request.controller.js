import { z } from "zod";

import {
  createVerseServerFlowRequest,
  VerseServerIntegrationError,
} from "../services/verseserver.service.js";

const youtubeUrlSchema = z
  .string()
  .trim()
  .url("Please provide a valid YouTube URL.")
  .max(2048)
  .refine((value) => {
    try {
      const hostname = new URL(value).hostname.toLowerCase();

      return [
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
        "www.youtu.be",
      ].includes(hostname);
    } catch {
      return false;
    }
  }, "Please provide a valid YouTube link.");

const timestampSchema = z.number().int().min(0).max(86400);

const createFlowRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    artist: z.string().trim().max(120).optional(),
    youtubeUrl: youtubeUrlSchema,
    startSeconds: timestampSchema.optional(),
    endSeconds: timestampSchema.optional(),
    category: z.enum(["GLOBAL", "NEPALI", "HINDI"]),
    message: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine(
    (data) =>
      (data.startSeconds === undefined &&
        data.endSeconds === undefined) ||
      (data.startSeconds !== undefined &&
        data.endSeconds !== undefined &&
        data.endSeconds > data.startSeconds),
    {
      message:
        "Both timestamps are required and endSeconds must be greater than startSeconds.",
      path: ["endSeconds"],
    }
  );

export async function submitFlowRequest(req, res) {
  const parsed = createFlowRequestSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid Flow request details.",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  try {
    const request = await createVerseServerFlowRequest({
      ...parsed.data,

      // Never accept the requester ID from the mobile app.
      requesterUserId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Flow request submitted successfully.",
      data: request,
    });
  } catch (error) {
    console.error("VerseFlow request integration failed:", error.message);

    const statusCode =
      error instanceof VerseServerIntegrationError
        ? error.statusCode
        : 502;

    return res.status(statusCode).json({
      success: false,
      message:
        error instanceof VerseServerIntegrationError
          ? error.message
          : "Unable to submit Flow request.",
    });
  }
}
