import { before, after, test, mock } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import jwt from "jsonwebtoken";
import pool from "../src/config/database.js";
import router from "../src/routes/flows.routes.js";
import requests from "../src/routes/flow-request.routes.js";

const root = "/api/v1/versehana/flows";
const account = { id: "CaseSensitive", full_name: "  Public Name  " };
const secret = "local-test-service-secret-for-assertions";
const auth = "local-auth-secret-for-unit-tests-only";
const token = jwt.sign({ sub: account.id, type: "access" }, auth, {
  expiresIn: 60,
});
let base, proxy, upstream;
const seen = [];
let streamClosed;
before(async () => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    JWT_SECRET: auth,
    VERSEHANA_SERVICE_SECRET: secret,
  });
  mock.method(pool, "query", async (sql, [id]) => {
    assert.match(sql, /is_active=TRUE/);
    return { rows: id === account.id ? [account] : [] };
  });
  const stub = express().use(express.json());
  const likes = new Set();
  stub.use((req, res) => {
    seen.push({
      url: req.originalUrl,
      headers: req.headers,
      body: req.body,
      method: req.method,
    });
    const ok = (data, extra = {}) =>
      res.json({ success: true, data, ...extra });
    if (req.path === "/api/v1/flow-requests") return ok({ id: "r" });
    if (req.path === root) {
      const data = [
        { id: "a", category: "GLOBAL" },
        { id: "b", category: "HINDI" },
      ].filter((flow) => flow.category === req.query.category);
      return ok(data, {
        pagination: {
          page: Number(req.query.page),
          limit: 8,
          total: data.length,
          totalPages: data.length ? 1 : 0,
        },
      });
    }
    if (req.path.endsWith("/like")) {
      const { sub } = jwt.verify(req.headers.authorization.slice(7), secret);
      if (req.method === "PUT") likes.add(sub);
      else likes.delete(sub);
      return ok({ liked: likes.has(sub), likes: likes.size });
    }
    if (req.path.endsWith("/comments/other")) return res.sendStatus(404);
    if (req.path.endsWith("/comments"))
      return req.method === "POST"
        ? res
            .status(201)
            .json({ success: true, data: { ...req.body, mine: true } })
        : ok([], { pagination: { total: 0 } });
    if (req.path.endsWith("/playback"))
      return ok({
        playbackUrl: root + "/a/media?ticket=signed",
        expiresInSeconds: 300,
      });
    if (req.path.endsWith("/views")) return ok({ counted: true });
    if (req.path.endsWith("/media")) {
      if (req.get("Range") === "bytes=2-") {
        res.once("close", () => streamClosed(!res.writableEnded));
        res.status(206).type("video/mp4").write("x");
        return;
      }
      if (req.get("Range") === "bytes=999-")
        return res
          .set({ "Content-Range": "bytes */42", "Accept-Ranges": "bytes" })
          .sendStatus(416);
      return res
        .status(206)
        .set({
          "Content-Range": "bytes 0-1/42",
          "Accept-Ranges": "bytes",
          "X-View-Receipt": "receipt",
          "Content-Type": "video/mp4",
        })
        .send(Buffer.from("ab"));
    }
    return ok({ id: "a" });
  });
  upstream = stub.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.VERSESERVER_API_URL =
    "http://127.0.0.1:" + upstream.address().port;
  proxy = express()
    .use(express.json())
    .use("/api/flows", router)
    .use("/api/flow-requests", requests)
    .listen(0, "127.0.0.1");
  await once(proxy, "listening");
  base = "http://127.0.0.1:" + proxy.address().port + "/api/flows";
});
after(() => {
  proxy?.close();
  upstream?.close();
  mock.restoreAll();
});
function call(path, method = "GET", body, headers = {}) {
  return fetch(base + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      ...(body && { "Content-Type": "application/json" }),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
test("requires verified access and an active account", async () => {
  for (const value of [
    "",
    "broken",
    jwt.sign({ type: "access", sub: "inactive" }, auth),
    jwt.sign({ type: "access", sub: account.id }, auth, { expiresIn: -1 }),
  ]) {
    assert.equal(
      (await call("/a", "GET", undefined, { Authorization: "Bearer " + value }))
        .status,
      401,
    );
  }
  assert.equal(seen.length, 0);
});
test("assertions bind the account and expire, ignoring client identity", async () => {
  const res = await call("/a/playback", "POST", {
    sub: "fake",
    name: "fake",
    role: "ADMIN",
  });
  assert.equal(res.status, 200);
  const { headers, body } = seen.at(-1);
  assert.equal(body, undefined);
  assert.equal(headers["x-versehana-service-secret"], secret);
  const assertion = headers.authorization.slice(7);
  const claims = jwt.verify(assertion, Buffer.from(secret), {
    issuer: "versehana",
    audience: "verseserver-flows",
    algorithms: ["HS256"],
  });
  assert.equal(claims.name, "Public Name");
  assert.equal(claims.sub, account.id);
  assert.equal(claims.role, "USER");
  assert.equal(claims.exp - claims.iat, 120);
  assert.throws(() => jwt.verify(assertion, auth));
  assert.throws(() =>
    jwt.verify(assertion, secret, { clockTimestamp: claims.exp }),
  );
});
test("category, pagination, empty page, detail and invalid inputs", async () => {
  const page = await (await call("?category=GLOBAL&limit=8")).json();
  assert.equal(page.success, true);
  assert.deepEqual(page.pagination, {
    page: 1,
    limit: 8,
    total: 1,
    totalPages: 1,
  });
  assert.deepEqual(page.data, [{ id: "a", category: "GLOBAL" }]);
  assert.match(seen.at(-1).url, /category=GLOBAL/);
  const empty = await (await call("?category=NEPALI&page=2")).json();
  assert.deepEqual(empty.data, []);
  assert.equal(empty.pagination.page, 2);
  const detail = await call("/a");
  assert.equal(detail.status, 200);
  assert.deepEqual(await detail.json(), { success: true, data: { id: "a" } });
  for (const path of [
    "?category=ADMIN_CHOICE",
    "?category=GLOBAL&page=0",
    "/a%2Fb",
    "?category=GLOBAL&status=ARCHIVED",
  ])
    assert.equal((await call(path)).status, 400);
});
test("idempotent likes keep the same subject and return upstream counts", async () => {
  for (const method of ["PUT", "PUT", "DELETE", "DELETE"]) {
    const liked = method === "PUT";
    assert.deepEqual((await (await call("/a/like", method)).json()).data, {
      liked,
      likes: Number(liked),
    });
  }
});
test("comment text, limit, ownership and deletion", async () => {
  assert.equal(
    (await call("/a/comments", "POST", { body: "  Hello  " })).status,
    201,
  );
  assert.deepEqual(seen.at(-1).body, { body: "Hello" });
  for (const body of [
    { body: " " },
    { body: "a".repeat(2001) },
    { body: "hello", mine: true },
  ])
    assert.equal((await call("/a/comments", "POST", body)).status, 400);
  assert.equal((await call("/a/comments?page=2")).status, 200);
  assert.equal((await call("/a/comments/other", "DELETE")).status, 404);
  assert.equal((await call("/a/comments/mine", "DELETE")).status, 200);
});
test("ticket, Range streaming, 416 and receipt forwarding", async () => {
  const { data } = await (await call("/a/playback", "POST")).json();
  assert.deepEqual(data, { ticket: "signed", expiresInSeconds: 300 });
  const range = (Range) =>
    call("/a/media", "GET", undefined, {
      Range,
      "X-Playback-Ticket": data.ticket,
    });
  const res = await range("bytes=0-1");
  assert.equal(res.status, 206);
  assert.equal(await res.text(), "ab");
  assert.equal(res.headers.get("content-length"), "2");
  assert.equal(res.headers.get("content-type"), "video/mp4");
  assert.equal(res.headers.get("content-range"), "bytes 0-1/42");
  assert.equal(res.headers.get("accept-ranges"), "bytes");
  assert.equal(seen.at(-1).headers.range, "bytes=0-1");
  assert.equal(seen.at(-1).url, root + "/a/media?ticket=signed");
  const receipt = res.headers.get("x-view-receipt");
  assert.equal(receipt, "receipt");
  const invalid = await range("bytes=999-");
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get("content-range"), "bytes */42");
  assert.equal(invalid.headers.get("accept-ranges"), "bytes");
  assert.equal((await range("bytes=1-2,4-5")).status, 416);
  const view = await call("/a/views", "POST", { receipt, watchedSeconds: 3.1 });
  assert.equal(view.status, 200);
  assert.deepEqual(await view.json(), {
    success: true,
    data: { counted: true },
  });
  assert.deepEqual(seen.at(-1).body, { receipt, watchedSeconds: 3.1 });
});
test("existing Flow Request validation and authenticated requester", async () => {
  const path = "/../flow-requests";
  assert.equal((await call(path, "POST", {})).status, 400);
  assert.equal(
    (
      await call(path, "POST", {
        title: "Test",
        youtubeUrl: "https://youtu.be/example",
        category: "GLOBAL",
      })
    ).status,
    201,
  );
  assert.equal(seen.at(-1).body.requesterUserId, account.id);
});
test(
  "disconnect during a partial response cancels the upstream media stream",
  { timeout: 5000 },
  async () => {
    const closed = new Promise((resolve) => {
      streamClosed = resolve;
    });
    const response = await call("/a/media", "GET", undefined, {
      Range: "bytes=2-",
      "X-Playback-Ticket": "signed",
    });
    assert.equal(response.status, 206);
    await response.body.cancel();
    assert.equal(await closed, true);
  },
);
