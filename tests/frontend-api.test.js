"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const apiSource = fs.readFileSync(path.join(__dirname, "../seu-echo/api.js"), "utf8");

function loadApi(fetchImpl) {
  const context = {
    console,
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: fetchImpl,
    encodeURIComponent,
  };
  vm.createContext(context);
  vm.runInContext(apiSource, context, { filename: "seu-echo/api.js" });
  return context;
}

test("api：响应头已到但正文一直不来时，超时仍然生效", async () => {
  let aborted = false;
  const harness = loadApi((url, init) => {
    init.signal.addEventListener("abort", () => { aborted = true; }, { once: true });
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => new Promise((resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const error = new Error("The operation was aborted");
          error.name = "AbortError";
          reject(error);
        }, { once: true });
      }),
    });
  });

  await assert.rejects(
    harness.api("/api/analyze", { method: "POST", body: { text: "测试" }, timeout: 30 }),
    (error) => error.code === "TIMEOUT"
  );
  assert.equal(aborted, true, "超时后应真正中止底层请求");
});

test("api：正常响应和业务错误保持原契约", async () => {
  const ok = loadApi(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, data: { mode: "lexicon" } }) }));
  assert.deepEqual(await ok.api("/api/analyze"), { ok: true, data: { mode: "lexicon" } });

  const limited = loadApi(async () => ({
    ok: false,
    status: 429,
    json: async () => ({ ok: false, error: { code: "RATE_LIMITED", message: "慢一点" } }),
  }));
  await assert.rejects(limited.api("/api/treeholes"), (error) => error.code === "RATE_LIMITED" && error.status === 429);

  const offline = loadApi(async () => { throw new TypeError("fetch failed"); });
  await assert.rejects(offline.api("/api/treeholes"), (error) => error.code === "NETWORK");
});

test("api：外部取消会真正中止底层请求，并与超时区分", async () => {
  let aborted = false;
  const harness = loadApi((url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener("abort", () => {
      aborted = true;
      const error = new Error("The operation was aborted");
      error.name = "AbortError";
      reject(error);
    }, { once: true });
  }));
  const controller = new AbortController();
  const pending = harness.api("/api/treeholes", {
    method: "POST",
    body: { content: "测试" },
    signal: controller.signal,
    timeout: 5000,
  });
  controller.abort();

  await assert.rejects(pending, (error) => error.code === "ABORTED");
  assert.equal(aborted, true, "外部取消应透传到 fetch 的 AbortSignal");
});
