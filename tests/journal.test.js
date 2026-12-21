"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const recordsSource = fs.readFileSync(path.join(__dirname, "../seu-echo/records.js"), "utf8");
const palette = ["#ffbf68", "#dbeaff", "#76bbff", "#c799ff", "#ff896d", "#70e0cc"];
const names = ["喜悦", "平静", "悲伤", "焦虑", "愤怒", "迷茫"];

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createJournalHarness({ toneIndex = 0, keywordTone = () => -1 } = {}) {
  const pending = deferred();
  const calls = [];
  let savedCount = 0;
  const textarea = { value: "心情好差", focus() {} };
  const button = { disabled: false, textContent: "保存手记" };
  const toneSelect = { selectedIndex: toneIndex };
  const note = { textContent: "", style: {} };
  const form = {};
  const dlg = {
    open: false,
    innerHTML: "",
    scrollTop: 0,
    showModal() { this.open = true; },
    close() { this.open = false; },
  };

  const context = {
    console,
    setTimeout(fn, ms) {
      const timer = setTimeout(fn, ms);
      timer.unref?.();
      return timer;
    },
    clearTimeout,
    toastTimer: null,
    echo: null,
    endEcho() {},
    dlg,
    day: new Date("2026-12-20T12:00:00"),
    state: {},
    tips: {},
    names,
    palette,
    dayKey: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    keywordTone,
    toneOf: (dom) => ({ 喜悦: 0, 释然: 0, 期待: 0, 感激: 0, 平静: 1, 麻木: 1, 悲伤: 2, 委屈: 2, 孤独: 2, 疲惫: 2, 自卑: 2, 羞耻: 2, 焦虑: 3, 愤怒: 4, 迷茫: 5 }[dom] ?? 1),
    mood: (item) => palette[item.tone >= 0 ? item.tone : 1],
    save() { savedCount += 1; },
    fail(error) { throw error; },
    analyzeMood(text) {
      calls.push(text);
      return pending.promise;
    },
    clock: () => 100,
    lightAt: 0,
    moveUntil: 0,
    view: 2,
    entries: [],
    tint: null,
    lakeCache: null,
    dirty: false,
    q(selector) {
      return {
        "#draft": form,
        "#draft textarea": textarea,
        "#draft .primary": button,
        "#tone": toneSelect,
        ".note": note,
      }[selector];
    },
    mode(k) {
      context.view = k;
      dlg.close();
      context.entries = vm.runInContext("priv", context);
    },
  };

  vm.createContext(context);
  vm.runInContext(recordsSource, context, { filename: "seu-echo/records.js" });
  // writing() 只画握笔素材；这里只验证提交与本地持久化。
  context.writing = () => {};

  return {
    context,
    pending,
    calls,
    dlg,
    button,
    get savedCount() { return savedCount; },
    get priv() { return vm.runInContext("priv", context); },
    async submit() {
      await context.compose();
      let settled = false;
      const submission = form.onsubmit({ preventDefault() {} });
      Promise.resolve(submission).then(() => { settled = true; });
      // 只等一轮事件循环：真正的提交处理器若在等分析接口，这里仍然不会 settle。
      await new Promise((resolve) => setImmediate(resolve));
      return { settled };
    },
  };
}

test("自动识别心情：手记先同步落本机并关闭弹层，不等分析接口", async () => {
  const harness = createJournalHarness();
  const { settled } = await harness.submit();

  assert.equal(settled, true, "提交处理器不应等待分析接口");
  assert.equal(harness.dlg.open, false, "保存后应立即关闭弹层");
  assert.equal(harness.button.disabled, false, "按钮状态应复原");
  assert.equal(harness.button.textContent, "保存手记");
  assert.equal(harness.calls.length, 1, "自动模式应在后台发起一次分析");
  assert.equal(harness.calls[0], "心情好差");
  assert.equal(harness.savedCount, 1, "应已写入 localStorage");

  const [item] = harness.priv;
  assert.equal(item.text, "心情好差");
  assert.equal(item.place, "我的手记");
  assert.equal(item.day, "2026-12-20");
  assert.equal(item.tone, -1, "分析返回前保持自动");
  assert.equal(item.dom, "");
  assert.equal(item.col, palette[1]);
});

test("后台给出明确情绪后更新已保存的手记，并且只保存这一条", async () => {
  const harness = createJournalHarness();
  await harness.submit();
  const [item] = harness.priv;

  harness.pending.resolve({
    dominant: "悲伤",
    emotions: [{ label: "悲伤", score: 0.86 }],
    valence: -0.72,
    arousal: 0.4,
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(harness.priv.length, 1);
  assert.equal(item.dom, "悲伤");
  assert.equal(item.tone, 2);
  assert.equal(item.v, -0.72);
  assert.equal(item.a, 0.4);
  assert.equal(item.col, palette[2]);
  assert.equal(harness.savedCount, 2, "更新后应重新持久化");
});

test("分析结果不明确或失败时保留已保存的本地手记", async () => {
  const ambiguous = createJournalHarness();
  await ambiguous.submit();
  ambiguous.pending.resolve({
    dominant: "焦虑",
    emotions: [{ label: "焦虑", score: 0.58 }, { label: "释然", score: 0.58 }],
    valence: -0.1,
    arousal: 0.5,
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ambiguous.priv.length, 1);
  assert.equal(ambiguous.priv[0].dom, "");
  assert.equal(ambiguous.priv[0].tone, -1);
  assert.equal(ambiguous.savedCount, 1);

  const offline = createJournalHarness({ keywordTone: () => 2 });
  await offline.submit();
  assert.equal(offline.priv[0].dom, "悲伤", "联网前先用本地关键词兜底");
  offline.pending.reject(new Error("offline"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(offline.priv.length, 1);
  assert.equal(offline.priv[0].dom, "悲伤");
  assert.equal(offline.priv[0].tone, -1);
  assert.equal(offline.savedCount, 1);
});

test("等待分析时删掉手记，返回后不会再写回；手动选色调不发请求", async () => {
  const deleted = createJournalHarness();
  await deleted.submit();
  deleted.priv.length = 0;
  deleted.pending.resolve({
    dominant: "悲伤",
    emotions: [{ label: "悲伤", score: 0.9 }],
    valence: -0.8,
    arousal: 0.3,
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(deleted.priv.length, 0);
  assert.equal(deleted.savedCount, 1);

  const manual = createJournalHarness({ toneIndex: 1 });
  await manual.submit();
  assert.equal(manual.calls.length, 0);
  assert.equal(manual.priv[0].tone, 0);
  assert.equal(manual.priv[0].dom, "");
  assert.equal(manual.savedCount, 1);
});
