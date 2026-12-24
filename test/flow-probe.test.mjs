import { test, after } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Replace only the native bindings. Exercise the real service, including its
// AbortSignal bridge, ticket exchange and consumption of a streaming response.
const bindings = new Map([
  ["@/constants/api", 'export const API={baseUrl:"https://hana.invalid"}'],
  [
    "./auth-storage",
    'export const authStorage={getAccessToken:async()=>"access"}',
  ],
  ["expo/fetch", "export const fetch=(...args)=>globalThis.fetch(...args)"],
]);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    const source = bindings.get(specifier);
    if (!source) return next(specifier, context);
    return {
      shortCircuit: true,
      url: "data:text/javascript," + encodeURIComponent(source),
    };
  },
});
const { flows } = await import("../src/services/flows.ts");
hooks.deregister();
const original = globalThis.fetch;
after(() => {
  globalThis.fetch = original;
});
const media = "https://hana.invalid/api/flows/id/media";
const headers = {
  Authorization: "Bearer access",
  "X-Playback-Ticket": "ticket",
};
function setup(probe) {
  globalThis.fetch = async (uri, options) => {
    if (uri.endsWith("/playback")) {
      assert.equal(options.method, "POST");
      assert.equal(options.headers.Authorization, headers.Authorization);
      return Response.json({
        success: true,
        data: { ticket: "ticket", expiresInSeconds: 300 },
      });
    }
    assert.equal(uri, media);
    assert.deepEqual(options.headers, { ...headers, Range: "bytes=0-0" });
    return probe(options.signal);
  };
}
test("one-byte probe drains response and retains the authenticated player source", async () => {
  const response = new Response(new Uint8Array([1]), {
    status: 206,
    headers: { "X-View-Receipt": "first" },
  });
  setup(() => response);
  const session = await flows.playback("id", new AbortController().signal);
  assert.equal(response.bodyUsed, true);
  assert.equal(response.body.locked, false);
  assert.deepEqual(session.source, { uri: media, headers });
  assert.equal(session.receipt, "first");
});
for (const [status, receipt] of [
  [200, "receipt"],
  [416, "receipt"],
  [206, ""],
  [401, ""],
]) {
  test(
    "cancel invalid probe " + status + (receipt ? "" : " without receipt"),
    async () => {
      let canceled = false;
      setup(
        () =>
          new Response(
            new ReadableStream({
              cancel() {
                canceled = true;
              },
            }),
            { status, headers: receipt ? { "X-View-Receipt": receipt } : {} },
          ),
      );
      await assert.rejects(
        flows.playback("id", new AbortController().signal),
        status === 401 ? /sign in/ : /start video/,
      );
      assert.equal(canceled, true);
    },
  );
}
test("external abort remains wired during the probe body read", async () => {
  const controller = new AbortController();
  setup(
    (signal) =>
      new Response(
        new ReadableStream({
          start(stream) {
            signal.addEventListener("abort", () =>
              stream.error(Error("aborted")),
            );
            setImmediate(() => controller.abort());
          },
        }),
        { status: 206, headers: { "X-View-Receipt": "receipt" } },
      ),
  );
  await assert.rejects(flows.playback("id", controller.signal), /aborted/);
});
