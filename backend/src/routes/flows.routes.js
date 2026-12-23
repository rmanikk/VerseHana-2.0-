import { Router } from "express";
import { z } from "zod";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { publishedFlow } from "../controllers/flows.controller.js";

const router = Router();
router.use(authenticateToken);
const page = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(160).optional(),
  })
  .strict();
router.get(
  "/",
  publishedFlow("", {
    query: page.extend({ category: z.enum(["GLOBAL", "NEPALI", "HINDI"]) }),
  }),
);
router.get("/:id", publishedFlow(""));
router.put("/:id/like", publishedFlow("/like"));
router.delete("/:id/like", publishedFlow("/like"));
router.get("/:id/comments", publishedFlow("/comments", { query: page }));
router.post(
  "/:id/comments",
  publishedFlow("/comments", {
    body: z.object({ body: z.string().trim().min(1).max(2000) }).strict(),
  }),
);
router.delete("/:id/comments/:commentId", publishedFlow("/comments"));
router.post("/:id/playback", publishedFlow("/playback"));
router.get("/:id/media", publishedFlow("/media"));
router.post(
  "/:id/views",
  publishedFlow("/views", {
    body: z
      .object({
        receipt: z.string().min(1),
        watchedSeconds: z.number().positive().max(300),
      })
      .strict(),
  }),
);
export default router;
