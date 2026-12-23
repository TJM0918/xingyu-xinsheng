"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../seu-echo");
const apiSource = fs.readFileSync(path.join(root, "api.js"), "utf8");
const recordsSource = fs.readFileSync(path.join(root, "records.js"), "utf8");
const palette = ["#ffbf68", "#dbeaff", "#76bbff", "#c799ff", "#ff896d", "#70e0cc"];

function createHarness(fetchImpl = async () => { throw new Error("unexpected fetch"); }) {
  const calls = [];
  const dlg = {
    open: false,
    innerHTML: "",
    scrollTop: 0,
    addEventListener() {},
    showModal() { this.open = true; },
    close() { this.open = false; },
  };
  const context = {
    console,
    Date,
    Number,
    String,
    Math,
    JSON,
    Object,
    Array,
    Error,
    Promise,
    AbortController,
    setTimeout,
    clearTimeout,
    encodeURIComponent,
    palette,
    dlg,
    echo: null,
    endEcho() {},
    tips: {},
    q() { return null; },
    save() {},
    dirty: false,
    fetch(url, init) {
      calls.push(url);
      return fetchImpl(url, init);
    },
  };
  vm.createContext(context);
  vm.runInContext(apiSource, context, { filename: "seu-echo/api.js" });
  vm.runInContext(recordsSource, context, { filename: "seu-echo/records.js" });
  return { context, calls, dlg };
}

function okJson(payload) {
  return { ok: true, status: 200, json: async () => payload };
}

test("时间统一显示为 YYYY-MM-DD HH:mm，不带秒", () => {
  const { context } = createHarness();
  context.stamp = new Date(2026, 11, 23, 21, 5, 42).getTime();
  assert.equal(vm.runInContext("minuteTime(stamp)", context), "2026-12-23 21:05");
  assert.equal(vm.runInContext("minuteTime('not-a-date')", context), "");
});

test("星图数据使用实际公开时间，同时保留原始创建时间排序字段", () => {
  const { context } = createHarness();
  context.raw = {
    id: "star-1",
    content: "今天终于把实验做完了",
    createdAt: "2026-12-20T08:00:00.000Z",
    publishAt: "2026-12-23T13:05:00.000Z",
    dominantEmotion: "释然",
    campusLocationLabel: "图书馆",
    resonanceCount: 2,
    resonated: true,
    isMine: true,
    isLatestMine: true,
  };
  const item = vm.runInContext("starToItem(raw)", context);
  assert.equal(item.time, Date.parse("2026-12-20T08:00:00.000Z"));
  assert.equal(item.publishedAt, Date.parse("2026-12-23T13:05:00.000Z"));
  assert.equal(item.dom, "释然");
});

test("星星总览和详情都显示到分钟的时间，总览额外显示心情", () => {
  const { context, dlg } = createHarness();
  const created = new Date(2026, 11, 20, 8, 0, 59).getTime();
  const published = new Date(2026, 11, 23, 21, 5, 42).getTime();
  context.items = [
    {
      id: "star-1",
      text: "今晚的风很轻",
      place: "图书馆",
      time: created,
      publishedAt: published,
      dom: "释然",
      mine: false,
      liked: false,
      count: 3,
      responses: [],
    },
    {
      id: "star-2",
      text: "还没有识别出情绪",
      place: "宿舍",
      time: published,
      publishedAt: published,
      dom: "",
      mine: true,
      liked: true,
      count: 0,
      responses: [],
    },
  ];
  vm.runInContext("pub.splice(0,pub.length,...items);shown=pub;view=0;filterPlace='';", context);

  context.listSky();
  assert.match(dlg.innerHTML, /2026-12-23 21:05/);
  assert.match(dlg.innerHTML, /心情：释然/);
  assert.match(dlg.innerHTML, /心情：未识别/);
  assert.match(dlg.innerHTML, /✦ 已同感/);
  assert.ok(!dlg.innerHTML.includes("21:05:42"), "不应显示秒");
  assert.ok(!dlg.innerHTML.includes("2026-12-20 08:00"), "应展示公开时间而不是原始创建时间");

  context.readStar(0);
  assert.match(dlg.innerHTML, /<h2>图书馆 · 2026-12-23 21:05<\/h2>/);
  assert.ok(!dlg.innerHTML.includes("21:05:42"));
});

test("纸船总览逐页加载全部来信，显示到分钟的时间，并可进入详情", async () => {
  const first = {
    id: "m1",
    content: "第一艘纸船",
    createdAt: new Date(2026, 11, 23, 20, 7, 55).toISOString(),
    counterpart: { label: "匿名同学" },
    isPool: true,
    threadId: "t1",
  };
  const second = {
    id: "m2",
    content: "第二艘纸船",
    createdAt: new Date(2026, 11, 23, 20, 9, 4).toISOString(),
    counterpart: { label: "匿名同学" },
    isPool: true,
    threadId: "t2",
  };
  const harness = createHarness(async (url) => {
    const u = new URL(url, "http://localhost");
    assert.equal(u.pathname, "/api/mailbox/pool");
    assert.equal(u.searchParams.get("limit"), "50");
    const page = Number(u.searchParams.get("page"));
    if (page === 1) {
      return okJson({ ok: true, data: [first], meta: { page: 1, limit: 50, total: 2, hasMore: true } });
    }
    assert.equal(page, 2);
    return okJson({ ok: true, data: [second], meta: { page: 2, limit: 50, total: 2, hasMore: false } });
  });
  const { context, dlg } = harness;

  await context.listBoats();
  assert.equal(harness.calls.length, 2);
  assert.equal(vm.runInContext("letters.length", context), 2);
  assert.match(dlg.innerHTML, /纸船总览/);
  assert.match(dlg.innerHTML, /匿名同学 · 2026-12-23 20:07/);
  assert.match(dlg.innerHTML, /匿名同学 · 2026-12-23 20:09/);
  assert.match(dlg.innerHTML, /第一艘纸船/);
  assert.match(dlg.innerHTML, /第二艘纸船/);
  assert.ok(!dlg.innerHTML.includes("20:07:55"), "总览不应显示秒");

  context.idx = 0;
  context.readMail();
  assert.match(dlg.innerHTML, /一封校园来信/);
  assert.match(dlg.innerHTML, /匿名同学 · 2026-12-23 20:07/);
  assert.match(dlg.innerHTML, /第一艘纸船/);
  assert.match(dlg.innerHTML, /纸船总览/);

  vm.runInContext("net.hidden=['m2']", context);
  await context.listBoats();
  assert.equal(vm.runInContext("letters.length", context), 1);
  assert.match(dlg.innerHTML, /第一艘纸船/);
  assert.ok(!dlg.innerHTML.includes("第二艘纸船"));
});
