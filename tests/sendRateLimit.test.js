"use strict";

process.env.NODE_ENV = "test";
process.env.AUDIT_HMAC_SECRET = "test-audit-secret";
process.env.RATE_LIMIT_ENABLED = "true";

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const config = require("../src/config");
const { createApp } = require("../src/app");
const { connectDatabase, disconnectDatabase } = require("../src/config/database");
const Treehole = require("../src/models/Treehole");
const Resonance = require("../src/models/Resonance");
const Mailbox = require("../src/models/Mailbox");
const ModerationLog = require("../src/models/ModerationLog");

let mongod;
let app;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

before(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDatabase(mongod.getUri());
  app = createApp();
});

after(async () => {
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([
    Treehole.deleteMany({}),
    Resonance.deleteMany({}),
    Mailbox.deleteMany({}),
    ModerationLog.deleteMany({}),
  ]);
});

async function newSession() {
  const agent = request.agent(app);
  const res = await agent.get("/api/session").expect(200);
  return { agent, id: res.body.data.anonymousId };
}

function assertSendLimited(res) {
  assert.equal(res.status, 429);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.error.code, "RATE_LIMITED");
  assert.equal(res.body.error.message, "一分钟内只能发送一条，请稍后再试。");
  assert.equal(res.body.error.details.limiter, "send");
}

test("发送限流默认是同一用户每分钟 1 次、窗口 60 秒", async () => {
  assert.equal(config.rateLimit.enabled, true);
  assert.equal(config.rateLimit.sendPerMin, 1);

  const { agent } = await newSession();
  const first = await agent
    .post("/api/mailbox")
    .send({ content: "第一封信，想慢慢说。" })
    .expect(201);
  assert.equal(first.body.ok, true);

  const second = await agent.post("/api/mailbox").send({ content: "紧接着的第二封信。" });
  assertSendLimited(second);
  assert.match(String(second.headers["ratelimit-policy"] || ""), /1;w=60/);
  assert.ok(Number(second.headers["retry-after"]) > 0);
});

test("心事、寄信、两种回信入口共用同一份额度，其他用户不受影响", async () => {
  const a = await newSession();
  await a.agent
    .post("/api/treeholes")
    .send({ content: "今天把作业写完啦，终于松了一口气。", isPublic: true })
    .expect(201);
  assertSendLimited(await a.agent.post("/api/mailbox").send({ content: "换一种发送也不可以。" }));

  const b = await newSession();
  await b.agent.post("/api/mailbox").send({ content: "我是另一个同学，第一封可以发。" }).expect(201);
  assertSendLimited(
    await b.agent
      .post("/api/mailbox/reply")
      .send({ replyToId: "000000000000000000000000", content: "第一次走回复入口，但已经发过一条。" })
  );

  const c = await newSession();
  await c.agent.post("/api/mailbox").send({ content: "发送过一条之后，路径式回信也要等一分钟。" }).expect(201);
  assertSendLimited(
    await c.agent
      .post("/api/mailbox/000000000000000000000000/reply")
      .send({ content: "第二次换一条回信路径。" })
  );

  const d = await newSession();
  await d.agent.post("/api/mailbox").send({ content: "别的用户仍有自己的额度。" }).expect(201);
});

test("参数校验或内容审核失败不消耗一分钟额度", async () => {
  const invalid = await newSession();
  await invalid.agent.post("/api/mailbox").send({ content: "" }).expect(400);
  await wait(30);
  await invalid.agent.post("/api/mailbox").send({ content: "改好之后的第一条有效信件。" }).expect(201);
  assertSendLimited(await invalid.agent.post("/api/mailbox").send({ content: "成功发送后的第二条。" }));

  const blocked = await newSession();
  await blocked.agent
    .post("/api/mailbox")
    .send({ content: "加我微信 abc12345，我们私下聊。" })
    .expect(422);
  await wait(30);
  await blocked.agent.post("/api/mailbox").send({ content: "删掉那些信息后重新写的一封信。" }).expect(201);
  assertSendLimited(await blocked.agent.post("/api/mailbox").send({ content: "顺利发送后的下一条。" }));
});
