"use strict";

process.env.NODE_ENV = "test";
process.env.AUDIT_HMAC_SECRET = "test-audit-secret";
process.env.RATE_LIMIT_ENABLED = "false";

const { before, after, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const { createApp } = require("../src/app");
const { connectDatabase, disconnectDatabase } = require("../src/config/database");
const Treehole = require("../src/models/Treehole");
const Resonance = require("../src/models/Resonance");
const Mailbox = require("../src/models/Mailbox");
const ModerationLog = require("../src/models/ModerationLog");
const { formatDateOnly } = require("../src/utils/date");
const { purgeExpiredPublicStars } = require("../src/services/starLifecycle");

let mongod;
let app;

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

async function createPublic(agent, overrides = {}) {
  return agent
    .post("/api/treeholes")
    .send({
      content: "期末机考和 C++ 实验挤在一起，真的有点喘不过气。",
      emotion: "negative",
      intensity: 8,
      isPublic: true,
      sceneTag: "cpp_lab",
      ...overrides,
    })
    .expect(201);
}

test("健康检查与前端 analyze 契约", async () => {
  const health = await request(app).get("/api/health").expect(200);
  assert.equal(health.body.data.db, "connected");

  const analyze = await request(app)
    .post("/api/analyze")
    .send({ text: "明天 C++ 实验，好焦虑，感觉复习不完" })
    .expect(200);

  assert.equal(analyze.body.ok, true);
  assert.equal(analyze.body.meta.mode, "local");
  assert.equal(analyze.body.data.polarity, "negative");
  assert.ok(Array.isArray(analyze.body.data.emotions));
  assert.equal(typeof analyze.body.data.risk.level, "number");
});

test("匿名会话：Cookie 保持同一个 UUID，轮换后得到新身份", async () => {
  const { agent, id } = await newSession();
  assert.match(id, /^[0-9a-f-]{36}$/i);

  const again = await agent.get("/api/session").expect(200);
  assert.equal(again.body.data.anonymousId, id);

  const rotated = await agent.post("/api/session").expect(201);
  assert.notEqual(rotated.body.data.anonymousId, id);
  const afterRotate = await agent.get("/api/session").expect(200);
  assert.equal(afterRotate.body.data.anonymousId, rotated.body.data.anonymousId);
});

test("私密树洞：只本人可见，返回本地 AI 安抚，不进入公开池", async () => {
  const { agent, id } = await newSession();
  const res = await agent
    .post("/api/treeholes")
    .send({
      content: "C++ 实验一直报错，我怀疑只有我这么笨。",
      emotion: "negative",
      intensity: 9,
      isPublic: false,
      sceneTag: "cpp_lab",
    })
    .expect(201);

  assert.equal(res.body.data.visibility, "private");
  assert.equal(res.body.data.isMine, true);
  assert.ok(res.body.data.comfort.text.length > 20);
  assert.equal(res.body.data.comfort.provider, "local");
  assert.equal(JSON.stringify(res.body).includes(id), false);

  const publicList = await request(app).get("/api/treeholes").expect(200);
  assert.equal(publicList.body.data.length, 0);

  const mine = await agent.get("/api/treeholes/mine").expect(200);
  assert.equal(mine.body.data.length, 1);
  assert.ok(mine.body.data[0].comfort);

  const other = await newSession();
  await other.agent.get(`/api/treeholes/${res.body.data.id}`).expect(404);
});

test("公开树洞：分页时序流，陌生人只能看到公开内容", async () => {
  const a = await newSession();
  const created = await createPublic(a.agent);

  assert.equal(created.body.data.visibility, "public");
  assert.equal(created.body.data.comfort, undefined);

  const b = await newSession();
  const list = await b.agent.get("/api/treeholes?page=1&limit=10").expect(200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].isMine, false);
  assert.equal(list.body.data[0].resonated, false);
  assert.equal(list.body.meta.ranking, "none");
  assert.equal(list.body.meta.comments, "disabled");
  assert.equal(JSON.stringify(list.body).includes(a.id), false);
});

test("共鸣是唯一互动：可切换、不可给自己点、没有评论区", async () => {
  const a = await newSession();
  const created = await createPublic(a.agent);
  const b = await newSession();
  const id = created.body.data.id;

  const first = await b.agent.post(`/api/treeholes/${id}/resonate`).expect(200);
  assert.equal(first.body.data.resonated, true);
  assert.equal(first.body.data.resonanceCount, 1);

  const second = await b.agent.post(`/api/treeholes/${id}/resonate`).expect(200);
  assert.equal(second.body.data.resonated, false);
  assert.equal(second.body.data.resonanceCount, 0);

  const self = await a.agent.post(`/api/treeholes/${id}/resonate`).expect(400);
  assert.equal(self.body.error.code, "CANNOT_RESONATE_SELF");

  await b.agent.post(`/api/treeholes/${id}/comments`).send({ content: "hi" }).expect(404);
});

test("时间胶囊：未来公开的树洞不出现在广场，但本人可见", async () => {
  const a = await newSession();
  const publishAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const created = await createPublic(a.agent, { publishAt });
  assert.equal(created.body.data.visibility, "scheduled");

  const publicList = await request(app).get("/api/treeholes").expect(200);
  assert.equal(publicList.body.data.length, 0);

  const mine = await a.agent.get("/api/treeholes/mine").expect(200);
  assert.equal(mine.body.data[0].visibility, "scheduled");

  const b = await newSession();
  await b.agent.get(`/api/treeholes/${created.body.data.id}`).expect(404);
  await a.agent.get(`/api/treeholes/${created.body.data.id}`).expect(200);
});

test("删除树洞：只有发布者能删除，关联共鸣一起清理", async () => {
  const a = await newSession();
  const b = await newSession();
  const created = await createPublic(a.agent);
  const id = created.body.data.id;

  await b.agent.post(`/api/treeholes/${id}/resonate`).expect(200);
  await b.agent.delete(`/api/treeholes/${id}`).expect(404);
  await a.agent.delete(`/api/treeholes/${id}`).expect(200);

  await a.agent.get(`/api/treeholes/${id}`).expect(404);
  assert.equal(await Resonance.countDocuments({}), 0);
});

test("风控：危机表达被拦截且不落库，同时返回求助信息", async () => {
  const { agent } = await newSession();
  const res = await agent
    .post("/api/treeholes")
    .send({
      content: "我不想活了，真的想消失",
      emotion: "negative",
      intensity: 10,
      isPublic: false,
    })
    .expect(422);

  assert.equal(res.body.error.code, "CRISIS_SUPPORT");
  assert.ok(res.body.error.details.support.hotlines.length >= 3);
  assert.equal(await Treehole.countDocuments({}), 0);
  assert.equal(await ModerationLog.countDocuments({ scope: "private" }), 1);
});

test("风控：公开内容含具体身份信息时要求重写", async () => {
  const { agent } = await newSession();
  const res = await agent
    .post("/api/treeholes")
    .send({
      content: "曝光一下，张三，学号 202312345678，手机 13800138000",
      emotion: "negative",
      intensity: 7,
      isPublic: true,
    })
    .expect(422);

  assert.equal(res.body.error.code, "CONTENT_NEEDS_REWRITE");
  assert.equal(await Treehole.countDocuments({}), 0);
});

test("匿名信箱：发送、未读、阅读、回复、线程与删除", async () => {
  const a = await newSession();
  const b = await newSession();

  const sent = await a.agent
    .post("/api/mailbox")
    .send({ toId: b.id, content: "最近还好吗？看到你也在熬机考。", isAnonymous: true })
    .expect(201);

  assert.equal(sent.body.data.direction, "sent");
  const threadId = sent.body.data.threadId;

  const unread = await b.agent.get("/api/mailbox/unread-count").expect(200);
  assert.equal(unread.body.data.unreadCount, 1);

  const inbox = await b.agent.get("/api/mailbox/inbox").expect(200);
  assert.equal(inbox.body.data.length, 1);
  assert.equal(inbox.body.data[0].isUnread, true);
  assert.equal(inbox.body.data[0].counterpart.label, "匿名同学");

  const opened = await b.agent.get(`/api/mailbox/${sent.body.data.id}`).expect(200);
  assert.equal(opened.body.data.direction, "inbox");
  assert.ok(opened.body.data.readAt);

  const reply = await b.agent
    .post("/api/mailbox/reply")
    .send({ replyToId: sent.body.data.id, content: "还好，谢谢你也在。今晚早点睡。" })
    .expect(201);
  assert.equal(reply.body.data.threadId, threadId);

  const aInbox = await a.agent.get("/api/mailbox/inbox").expect(200);
  assert.equal(aInbox.body.data.length, 1);
  assert.match(aInbox.body.data[0].content, /今晚早点睡/);

  const thread = await b.agent.get(`/api/mailbox/threads/${threadId}`).expect(200);
  assert.equal(thread.body.data.messages.length, 2);

  await b.agent.delete(`/api/mailbox/${sent.body.data.id}`).expect(200);
  const bInboxAfter = await b.agent.get("/api/mailbox/inbox").expect(200);
  assert.equal(bInboxAfter.body.data.length, 0);
});

test("信箱边界：不能发给自己，也不能交换联系方式", async () => {
  const a = await newSession();
  const b = await newSession();

  const self = await a.agent
    .post("/api/mailbox")
    .send({ toId: a.id, content: "写给自己的信", isAnonymous: true })
    .expect(400);
  assert.equal(self.body.error.code, "MAIL_TO_SELF");

  const contact = await a.agent
    .post("/api/mailbox")
    .send({ toId: b.id, content: "加我微信 abc12345", isAnonymous: false })
    .expect(422);
  assert.equal(contact.body.error.code, "MAILBOX_BOUNDARY");

  assert.equal(await Mailbox.countDocuments({}), 0);
});

test("漂流池：缺省 toId 的信进入公共池，作者自己看不到，也不进收件箱", async () => {
  const a = await newSession();
  const b = await newSession();

  const pooled = await a.agent
    .post("/api/mailbox")
    .send({ content: "今晚的湖面很安静，我把心事装进瓶子里漂走了。" })
    .expect(201);

  assert.equal(pooled.body.ok, true);
  assert.equal(pooled.body.data.isPool, true);
  assert.equal(pooled.body.data.content, "今晚的湖面很安静，我把心事装进瓶子里漂走了。");
  assert.equal(pooled.body.data.direction, "sent");
  assert.equal(pooled.body.data.threadId, pooled.body.meta.threadId);

  const pool = await b.agent.get("/api/mailbox/pool").expect(200);
  assert.equal(pool.body.data.length, 1);
  assert.equal(pool.body.data[0].id, pooled.body.data.id);
  assert.equal(pool.body.data[0].isPool, true);
  assert.equal(pool.body.data[0].counterpart.label, "匿名同学");
  assert.equal(pool.body.meta.total, 1);
  // 池子里不泄露作者的匿名 ID
  assert.equal(JSON.stringify(pool.body).includes(a.id), false);

  // 作者自己看不到刚投进池子的信
  const ownPool = await a.agent.get("/api/mailbox/pool").expect(200);
  assert.equal(ownPool.body.data.length, 0);

  // 池中信不会混进普通收件箱，也不计入未读
  const inbox = await b.agent.get("/api/mailbox/inbox").expect(200);
  assert.equal(inbox.body.data.length, 0);
  const unread = await b.agent.get("/api/mailbox/unread-count").expect(200);
  assert.equal(unread.body.data.unreadCount, 0);
});

test("漂流池：读者可以捡起并回信，回信寄回作者本人", async () => {
  const a = await newSession();
  const b = await newSession();
  const c = await newSession();

  const pooled = await a.agent
    .post("/api/mailbox")
    .send({ content: "湖边很安静，我把心事装进瓶子里漂走了。" })
    .expect(201);

  // 读者可以单独打开这封池中信
  const opened = await b.agent.get(`/api/mailbox/${pooled.body.data.id}`).expect(200);
  assert.equal(opened.body.data.isPool, true);
  assert.equal(opened.body.data.direction, "inbox");
  assert.equal(opened.body.data.content, pooled.body.data.content);

  // POST /api/mailbox/:id/reply
  const reply = await b.agent
    .post(`/api/mailbox/${pooled.body.data.id}/reply`)
    .send({ content: "我捡到你的纸船了，愿你今晚好眠。" })
    .expect(201);
  assert.equal(reply.body.data.direction, "sent");
  assert.equal(reply.body.data.isPool, false);
  assert.equal(reply.body.data.parentId, pooled.body.data.id);
  assert.equal(reply.body.data.threadId, pooled.body.data.threadId);

  // 回信寄回作者本人，所以：写回信的人（读者）在“已寄”里看到它，作者在“收件箱”里收到它。
  const sent = await b.agent.get("/api/mailbox/sent").expect(200);
  const back = sent.body.data.find((item) => item.id === reply.body.data.id);
  assert.ok(back, "写信的人应该能在已寄列表里看到回信");
  assert.equal(back.direction, "sent");
  assert.match(back.content, /纸船/);

  // 作者也在收件箱里收到这封回信
  const inbox = await a.agent.get("/api/mailbox/inbox").expect(200);
  assert.equal(inbox.body.data.length, 1);
  assert.equal(inbox.body.data[0].id, reply.body.data.id);
  assert.equal(inbox.body.data[0].direction, "inbox");
  assert.equal(inbox.body.data[0].isPool, false);

  // 另一种写法：POST /api/mailbox/reply { replyToId }
  const reply2 = await c.agent
    .post("/api/mailbox/reply")
    .send({ replyToId: pooled.body.data.id, content: "同一片湖，我也放了一只瓶子。" })
    .expect(201);
  assert.equal(reply2.body.data.parentId, pooled.body.data.id);

  const authorInbox = await a.agent.get("/api/mailbox/inbox").expect(200);
  assert.equal(authorInbox.body.data.length, 2);
});

test("漂流池：作者撤回后信不再漂在池子里，读者删除池中信返回 404", async () => {
  const a = await newSession();
  const b = await newSession();

  const pooled = await a.agent
    .post("/api/mailbox")
    .send({ content: "如果有人捡到这只瓶子，请替我笑一下。" })
    .expect(201);

  const before = await b.agent.get("/api/mailbox/pool").expect(200);
  assert.equal(before.body.data.length, 1);

  // 读者不能删除池中信（删除语义属于作者，读者删除会变成“作者撤回”）
  await b.agent.delete(`/api/mailbox/${pooled.body.data.id}`).expect(404);

  // 作者撤回
  await a.agent.delete(`/api/mailbox/${pooled.body.data.id}`).expect(200);

  const after = await b.agent.get("/api/mailbox/pool").expect(200);
  assert.equal(after.body.data.length, 0);
  assert.equal(after.body.meta.total, 0);

  // 撤回后读者也读不到
  await b.agent.get(`/api/mailbox/${pooled.body.data.id}`).expect(404);
});

test("漂流池：池中信可以被标记已读", async () => {
  const a = await newSession();
  const b = await newSession();

  const pooled = await a.agent
    .post("/api/mailbox")
    .send({ content: "今晚的月亮很圆，我把一句谢谢留在瓶子里。" })
    .expect(201);

  const marked = await b.agent
    .patch(`/api/mailbox/${pooled.body.data.id}/read`)
    .expect(200);
  assert.equal(marked.body.data.id, pooled.body.data.id);
  assert.ok(marked.body.data.readAt);

  // 标记后这封信不再是“未读”
  const pool = await b.agent.get("/api/mailbox/pool").expect(200);
  assert.equal(pool.body.data[0].isUnread, false);
});

test("定向寄信的老行为不受漂流池影响", async () => {
  const a = await newSession();
  const b = await newSession();

  const sent = await a.agent
    .post("/api/mailbox")
    .send({ toId: b.id, content: "定向的老朋友，最近还好吗？", isAnonymous: true })
    .expect(201);
  assert.equal(sent.body.data.isPool, false);
  assert.equal(sent.body.data.direction, "sent");

  // 定向信不进漂流池
  const pool = await b.agent.get("/api/mailbox/pool").expect(200);
  assert.equal(pool.body.data.length, 0);

  // 定向信仍然正常到达收件箱
  const inbox = await b.agent.get("/api/mailbox/inbox").expect(200);
  assert.equal(inbox.body.data.length, 1);
  assert.equal(inbox.body.data[0].isPool, false);
});

test("漂流池：按时间倒序分页，且只收别人的信", async () => {
  const a = await newSession();
  const b = await newSession();
  const c = await newSession();

  const first = await a.agent
    .post("/api/mailbox")
    .send({ content: "第一只瓶子，装着今晚的风。" })
    .expect(201);
  const second = await c.agent
    .post("/api/mailbox")
    .send({ content: "第二只瓶子，装着没说出口的话。" })
    .expect(201);

  const page1 = await b.agent.get("/api/mailbox/pool?page=1&limit=1").expect(200);
  assert.equal(page1.body.data.length, 1);
  assert.equal(page1.body.data[0].id, second.body.data.id);
  assert.equal(page1.body.meta.page, 1);
  assert.equal(page1.body.meta.limit, 1);
  assert.equal(page1.body.meta.total, 2);
  assert.equal(page1.body.meta.totalPages, 2);
  assert.equal(page1.body.meta.hasMore, true);

  const page2 = await b.agent.get("/api/mailbox/pool?page=2&limit=1").expect(200);
  assert.equal(page2.body.data.length, 1);
  assert.equal(page2.body.data[0].id, first.body.data.id);
  assert.equal(page2.body.meta.hasMore, false);

  // limit 上限沿用 50；池子忽略 unread 之类的多余参数而不是报错
  await b.agent.get("/api/mailbox/pool?limit=51").expect(400);
  await b.agent.get("/api/mailbox/pool?unread=true").expect(200);
});

test("统计：每日/每周/实时只统计已公开树洞", async () => {
  const a = await newSession();
  await createPublic(a.agent, {
    content: "复习不完，真的很焦虑。",
    emotion: "negative",
    intensity: 8,
  });
  await createPublic(a.agent, {
    content: "拿到 offer 了，今天特别开心！",
    emotion: "positive",
    intensity: 4,
  });
  await a.agent
    .post("/api/treeholes")
    .send({
      content: "这是一条只有我能看见的私密记录。",
      emotion: "negative",
      intensity: 10,
      isPublic: false,
      sceneTag: "sleep",
    })
    .expect(201);

  const today = formatDateOnly(new Date());
  const daily = await request(app).get(`/api/stats/daily?date=${today}`).expect(200);
  assert.equal(daily.body.data.total, 2);
  assert.equal(daily.body.data.distribution.negative, 1);
  assert.equal(daily.body.data.distribution.positive, 1);
  assert.equal(daily.body.data.distribution.neutral, 0);
  assert.equal(daily.body.data.hourly.length, 24);

  const weekly = await request(app).get(`/api/stats/weekly?start=${today}`).expect(200);
  assert.equal(weekly.body.data.total, 2);
  assert.equal(weekly.body.data.days.length, 7);

  const realtime = await request(app).get("/api/stats/realtime?limit=1").expect(200);
  assert.equal(realtime.body.data.total, 2);
  assert.equal(realtime.body.data.stars.length, 1);
  assert.equal(JSON.stringify(realtime.body).includes(a.id), false);

  const selfCheck = await a.agent.get("/api/stats/self-check?days=30").expect(200);
  assert.equal(selfCheck.body.data.total, 1);
  assert.equal(selfCheck.body.data.topTags[0].tag, "sleep");
  assert.match(selfCheck.body.data.summary, /失眠/);

  const b = await newSession();
  const bSelfCheck = await b.agent.get("/api/stats/self-check?days=30").expect(200);
  assert.equal(bSelfCheck.body.data.total, 0);

  await request(app).get("/api/stats/daily?date=2026-02-31").expect(400);
});

test("星星显示期限：超过 10 天从星海、列表、统计与互动中消失并被清理", async () => {
  const owner = await newSession();
  const other = await newSession();
  const DAY = 24 * 60 * 60 * 1000;
  const now = Date.now();

  async function publish(content) {
    const res = await createPublic(owner.agent, { content, emotion: "negative", intensity: 5 });
    return res.body.data.id;
  }

  const freshId = await publish("九天前亮起的星星，还在展示期限内。");
  const boundaryId = await publish("刚满十天还有一点余量的星星。");
  const expiredId = await publish("超过十天的星星应该已经消失。");
  const futureId = await publish("约好明天才亮的定时星星。");
  const privateRes = await owner.agent
    .post("/api/treeholes")
    .send({
      content: "三十天前的私密手记，没有公开期限。",
      emotion: "negative",
      intensity: 6,
      isPublic: false,
      sceneTag: "sleep",
    })
    .expect(201);
  const privateId = privateRes.body.data.id;

  await Promise.all([
    Treehole.updateOne({ _id: freshId }, { $set: { publishAt: new Date(now - 9 * DAY) } }),
    Treehole.updateOne(
      { _id: boundaryId },
      { $set: { publishAt: new Date(now - 10 * DAY + 5000) } }
    ),
    Treehole.updateOne({ _id: expiredId }, { $set: { publishAt: new Date(now - 10 * DAY - 60_000) } }),
    Treehole.updateOne({ _id: futureId }, { $set: { publishAt: new Date(now + DAY) } }),
    Treehole.updateOne({ _id: privateId }, { $set: { publishAt: new Date(now - 30 * DAY) } }),
  ]);
  await Resonance.create({ treeholeId: expiredId, anonymousId: "old-reader" });

  const visibleIds = [freshId, boundaryId].sort();
  const publicList = await other.agent.get("/api/treeholes?limit=50").expect(200);
  assert.deepEqual(publicList.body.data.map((item) => item.id).sort(), visibleIds);
  assert.equal(publicList.body.meta.total, 2);

  const mine = await owner.agent.get("/api/treeholes/mine?limit=50").expect(200);
  const mineIds = mine.body.data.map((item) => item.id);
  assert.ok(mineIds.includes(freshId) && mineIds.includes(boundaryId));
  assert.ok(mineIds.includes(futureId), "未到公开时间的定时星星，作者仍能在手记里看到");
  assert.ok(mineIds.includes(privateId), "私密记录不受公开星星期限影响");
  assert.equal(mineIds.includes(expiredId), false, "过期公开星星不应再出现在我的列表");

  const realtime = await other.agent.get("/api/stats/realtime?limit=50").expect(200);
  assert.equal(realtime.body.data.total, 2);
  assert.deepEqual(realtime.body.data.stars.map((star) => star.id).sort(), visibleIds);

  const today = formatDateOnly(new Date());
  const daily = await request(app).get(`/api/stats/daily?date=${today}`).expect(200);
  assert.equal(daily.body.data.total, 2, "过期的公开星星不再计入每日情绪统计");
  const weekly = await request(app).get(`/api/stats/weekly?start=${today}`).expect(200);
  assert.equal(weekly.body.data.total, 2, "过期的公开星星不再计入每周情绪统计");

  for (const actor of [owner, other]) {
    await actor.agent.get(`/api/treeholes/${expiredId}`).expect(404);
  }
  await owner.agent.delete(`/api/treeholes/${expiredId}`).expect(404);
  await other.agent.post(`/api/treeholes/${expiredId}/resonate`).expect(404);

  await other.agent.get(`/api/treeholes/${freshId}`).expect(200);
  await other.agent.get(`/api/treeholes/${boundaryId}`).expect(200);
  await other.agent.post(`/api/treeholes/${freshId}/resonate`).expect(200);
  await owner.agent.get(`/api/treeholes/${futureId}`).expect(200);
  await other.agent.get(`/api/treeholes/${futureId}`).expect(404);
  await owner.agent.get(`/api/treeholes/${privateId}`).expect(200);
  await other.agent.get(`/api/treeholes/${privateId}`).expect(404);

  const purged = await purgeExpiredPublicStars();
  assert.equal(purged.deleted, 1, "只清理真正超过期限的公开星星");
  assert.equal(purged.resonances, 1, "同时清理过期星星的共鸣记录");
  assert.equal(await Treehole.findById(expiredId), null);
  assert.equal(await Resonance.countDocuments({ treeholeId: expiredId }), 0);
  assert.ok(await Treehole.findById(freshId));
  assert.ok(await Treehole.findById(boundaryId));
  assert.ok(await Treehole.findById(futureId));
  assert.ok(await Treehole.findById(privateId), "定时星星与私密记录不能被清理");
});

test("元信息与支持资源可被前端直接读取", async () => {
  const meta = await request(app).get("/api/meta").expect(200);
  assert.equal(meta.body.data.features.publicComments, false);
  assert.equal(meta.body.data.features.heatRanking, false);
  assert.ok(meta.body.data.sceneTags.some((tag) => tag.value === "cpp_lab"));

  const support = await request(app).get("/api/support/resources").expect(200);
  assert.ok(support.body.data.hotlines.some((item) => item.phone === "12356"));
});

test("参数错误统一为 ok:false + 稳定错误码", async () => {
  const res = await request(app)
    .post("/api/treeholes")
    .send({ content: "", emotion: "nope", intensity: 99 })
    .expect(400);

  assert.equal(res.body.ok, false);
  assert.equal(res.body.error.code, "VALIDATION_ERROR");
  assert.ok(Array.isArray(res.body.error.details));
});

test("根路径托管现有前端，未知 API 返回 JSON 404", async () => {
  const page = await request(app).get("/").expect(200);
  assert.match(page.headers["content-type"], /text\/html/);
  assert.match(page.text, /星海|星语心声/);

  const missing = await request(app).get("/api/not-exist").expect(404);
  assert.equal(missing.body.ok, false);
  assert.equal(missing.body.error.code, "ROUTE_NOT_FOUND");
  assert.ok(missing.body.requestId);
});

test("发布时可以省略 emotion / intensity，由服务端分析补齐", async () => {
  const { agent } = await newSession();

  // 前端不再先调 /api/analyze 再发布：少一次往返，模型模式下少一次计费
  const res = await agent
    .post("/api/treeholes")
    .send({ content: "明明是我做的，功劳全被他拿走了", isPublic: true, mode: "public" })
    .expect(201);

  assert.ok(["positive", "negative", "neutral"].includes(res.body.data.emotion));
  assert.ok(
    Number.isInteger(res.body.data.intensity) && res.body.data.intensity >= 1 && res.body.data.intensity <= 10,
    "强度要落在 1~10"
  );
  assert.equal(typeof res.body.data.valence, "number");
  assert.equal(typeof res.body.data.arousal, "number");
  assert.equal(typeof res.body.data.dominantEmotion, "string");

  // 词表判的结果要标记来源，模型结果回填时才不会被词表覆盖
  const stored = await Treehole.findOne({ content: "明明是我做的，功劳全被他拿走了" }).lean();
  assert.equal(stored.analysis.provider, "lexicon");
});

test("星图带上校区地点：发布后不会掉成「其他」", async () => {
  const { agent } = await newSession();
  await agent
    .post("/api/treeholes")
    .send({
      content: "图书馆四楼靠窗的位置，今天终于把论文改完了。",
      isPublic: true,
      sceneTag: "gpa",
      campusLocation: "library",
    })
    .expect(201);

  const realtime = await request(app).get("/api/stats/realtime?limit=5").expect(200);
  const star = realtime.body.data.stars.find((item) => item.content.includes("图书馆"));
  assert.ok(star, "刚发布的公开心事应该出现在实时的星图里");
  assert.equal(star.campusLocation, "library");
  assert.equal(star.campusLocationLabel, "图书馆");
});
