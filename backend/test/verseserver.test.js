import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import {
  createVerseServerFlowRequest,
  getVerseServerMoods,
  getVerseServerMoodArtists,
  requestPublishedFlow,
} from "../src/services/verseserver.service.js";

const saved = { ...process.env };
const serviceSecret = "secret-for-outbound-tests";
const calls = [
  () => createVerseServerFlowRequest({ title: "song" }),
  () => getVerseServerMoods(),
  () => getVerseServerMoodArtists("a/b"),
  () =>
    requestPublishedFlow({ id: "Case", full_name: "Public" }, "/id", {
      method: "GET",
    }),
];
beforeEach(() => {
  process.env.NODE_ENV = "test";
  process.env.VERSEHANA_SERVICE_SECRET = serviceSecret;
});
afterEach(() => {
  for (const key of [
    "NODE_ENV",
    "VERSEHANA_SERVICE_SECRET",
    "VERSESERVER_API_URL",
  ]) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});
test("all integrations reject unsafe configuration before any request", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected request");
  });
  const rejected = async () => {
    for (const call of calls) await assert.rejects(call, { statusCode: 503 });
  };
  for (const url of [
    "",
    "bad url",
    "https://",
    "https://a:b@host",
    "https://user@host",
    "https://host?x=y",
    "http://example.org",
    "http://localhost.example.org",
    "ftp://127.0.0.1",
    "http://127.1",
    "http://2130706433",
    "https://host:99999",
  ]) {
    process.env.VERSESERVER_API_URL = url;
    await rejected();
  }
  process.env.NODE_ENV = "production";
  process.env.VERSESERVER_API_URL = "http://localhost";
  await rejected();
  process.env.VERSESERVER_API_URL = "https://host";
  process.env.VERSEHANA_SERVICE_SECRET = " ";
  await rejected();
  assert.equal(fetch.mock.calls.length, 0);
});
test("HTTPS and development loopback preserve paths, methods, signals and credential separation", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push([url, init]);
    return Response.json({ success: true, data: [] });
  });
  for (const base of [
    "https://service.example/base",
    "http://localhost:8080",
    "http://127.0.0.1",
    "http://[::1]:8888",
  ]) {
    process.env.VERSESERVER_API_URL = base + "///";
    requests.length = 0;
    for (const call of calls) await call();
    assert.deepEqual(
      requests.map(([url]) => url),
      [
        "/flow-requests",
        "/versehana-catalogue/moods",
        "/versehana-catalogue/moods/a%2Fb/artists",
        "/versehana/flows/id",
      ].map((path) => base + "/api/v1" + path),
    );
    for (const [i, [, init]] of requests.entries()) {
      assert.equal(init.method, i === 0 ? "POST" : "GET");
      assert.equal(init.redirect, "error");
      assert.equal(init.headers["x-versehana-service-secret"], serviceSecret);
      if (i < 3) {
        assert.equal(init.headers.Authorization, undefined);
        assert(init.signal instanceof AbortSignal);
      } else assert.match(init.headers.Authorization, /^Bearer /);
    }
  }
});
test("no authenticated request follows a redirect", async (t) => {
  let followed = 0;
  const server = createServer((req, res) => {
    if (req.url === "/destination") followed++;
    res.writeHead(307, { location: "/destination" }).end();
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  process.env.VERSESERVER_API_URL = "http://127.0.0.1:" + server.address().port;
  for (const call of calls) await assert.rejects(call);
  assert.equal(followed, 0);
});
