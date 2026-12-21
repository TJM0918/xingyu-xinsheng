"use strict";

// 发布请求被客户端超时取消时：后端要中止上游模型请求，并且不能把这条心事落库。
process.env.NODE_ENV = "test";
process.env.AUDIT_HMAC_SECRET = "test-audit-secret";
process.env.RATE_LIMIT_ENABLED = "false";
process.env.LLM_BASE_URL = "https://llm.test/v1";
process.env.LLM_API_KEY = "test-key";
process.env.LLM_MODEL = "test-model";
process.env.ANALYZER_MODE = "auto";
process.env.LLM_ANALYZE_TIMEOUT_MS = "5000";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const { MongoMemoryServer } = require("mongodb-memory-server");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, timeoutMs = 3000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (check()) return;
    await sleep(15);
  }
  throw new Error("waitFor timeout");
}

test("公开心事：客户端超时取消会中止上游模型识别且不落库", async () => {
  let upstreamRequests = 0;
  let upstreamClosed;
  const llm = http.createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      upstreamRequests += 1;
      upstreamClosed = new Promise((resolve) => {
        res.on("close", () => resolve(Boolean(res.writableEnded)));
      });
      // 故意不返回：正常情况只能等客户端中止或 5 秒模型超时。
    });
  });
  await new Promise((resolve) => llm.listen(0, "127.0.0.1", resolve));
  process.env.LLM_BASE_URL = `http://127.0.0.1:${llm.address().port}`;

  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri("xingyu_publish_abort");
  const { createApp } = require("../src/app");
  const { connectDatabase, disconnectDatabase } = require("../src/config/database");
  const Treehole = require("../src/models/Treehole");
  await connectDatabase(process.env.MONGODB_URI);
  const server = await new Promise((resolve) => {
    const listening = createApp().listen(0, "127.0.0.1", () => resolve(listening));
  });

  try {
    const controller = new AbortController();
    const pending = fetch(`http://127.0.0.1:${server.address().port}/api/treeholes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Anonymous-Id": crypto.randomUUID(),
      },
      body: JSON.stringify({
        content: "今晚的文献终于看完了，想把它留在星海里。",
        isPublic: true,
        mode: "public",
        sceneTag: "other",
        campusLocation: "library",
      }),
      signal: controller.signal,
    }).catch((error) => error);

    await waitFor(() => upstreamRequests === 1);
    controller.abort();
    const clientError = await pending;
    assert.equal(clientError.name, "AbortError", "客户端应立刻收到取消结果");

    const endedNormally = await Promise.race([
      upstreamClosed,
      sleep(1000).then(() => "timeout"),
    ]);
    assert.equal(endedNormally, false, "上游模型请求应被中止，而不是继续等待或正常结束");

    await sleep(120);
    assert.equal(await Treehole.countDocuments({}), 0, "被取消的公开心事不能落库");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await disconnectDatabase();
    await mongod.stop();
    llm.closeAllConnections();
    await new Promise((resolve) => llm.close(resolve));
  }
});
