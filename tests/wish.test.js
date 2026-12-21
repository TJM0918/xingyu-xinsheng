"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const recordsSource = fs.readFileSync(path.join(__dirname, "../seu-echo/records.js"), "utf8");
const palette = ["#ffbf68", "#dbeaff", "#76bbff", "#c799ff", "#ff896d", "#70e0cc"];

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

function createWishHarness() {
  const pending = [];
  const calls = [];
  let saveCount = 0;
  const effects = [];
  const closeListeners = [];
  const form = {};
  const textarea = { value: "", focusCount: 0, focus() { this.focusCount += 1; } };
  const placeSelect = { value: "不标地点" };
  const archive = { checked: true };
  const button = { disabled: false, textContent: "点亮一颗星" };
  const note = { textContent: "", style: {} };
  const cancelButton = {};
  const retryButton = {};
  const editButton = {};

  const dlg = {
    open: false,
    innerHTML: "",
    scrollTop: 0,
    addEventListener(type, handler) { if (type === "close") closeListeners.push(handler); },
    showModal() { this.open = true; },
    close() {
      if (!this.open) return;
      this.open = false;
      for (const handler of closeListeners) handler();
    },
  };

  const context = {
    console,
    Promise,
    Date,
    AbortController,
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
    view: 0,
    day: new Date("2026-12-21T12:00:00"),
    state: {},
    tips: {},
    names: ["喜悦", "平静", "悲伤", "焦虑", "愤怒", "迷茫"],
    palette,
    dayKey: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    keywordTone: () => -1,
    toneOf: () => 1,
    mood: () => palette[1],
    save() { saveCount += 1; },
    fail(error) { throw error; },
    supportCard() {},
    effect(item) { effects.push(item); },
    dirty: false,
    refreshSky: async () => {},
    starToItem(s) {
      return { id: String(s.id), text: s.content || "", mine: false, latest: false, liked: false, count: 0, responses: [] };
    },
    publishWish(text, place, { signal } = {}) {
      const d = deferred();
      calls.push({ text, place, signal, ...d });
      if (signal?.aborted) {
        d.reject(Object.assign(new Error("已取消发布"), { code: "ABORTED" }));
      } else {
        signal?.addEventListener("abort", () => {
          d.reject(Object.assign(new Error("已取消发布"), { code: "ABORTED" }));
        }, { once: true });
      }
      pending.push(d);
      return d.promise;
    },
    q(selector) {
      return {
        "#draft": form,
        "#draft textarea": textarea,
        "#draft select": placeSelect,
        "#archive": archive,
        "#draft .primary": button,
        "#wish-cancel": cancelButton,
        "#wish-retry": retryButton,
        "#wish-edit": editButton,
        ".note": note,
      }[selector];
    },
  };

  vm.createContext(context);
  vm.runInContext(recordsSource, context, { filename: "seu-echo/records.js" });

  return {
    context,
    dlg,
    form,
    textarea,
    placeSelect,
    archive,
    button,
    calls,
    pending,
    cancelButton,
    retryButton,
    editButton,
    effects,
    get saveCount() { return saveCount; },
    get pubCount() { return vm.runInContext("pub.length", context); },
    get priv() { return vm.runInContext("priv", context); },
    async submit() {
      await context.compose();
      return { submission: form.onsubmit({ preventDefault() {} }) };
    },
  };
}

test("公开心事提交后先显示正在识别，不提前放进星海", async () => {
  const h = createWishHarness();
  h.textarea.value = "今晚终于把拖了三周的实验报告写完了。";
  h.placeSelect.value = "图书馆";
  h.archive.checked = true;

  const { submission } = await h.submit();
  await flush();

  assert.match(h.dlg.innerHTML, /<h2>正在识别<\/h2>/);
  assert.match(h.dlg.innerHTML, /正在识别你的心事…/);
  assert.match(h.dlg.innerHTML, /识别完成后，星星才会亮起/);
  assert.equal(h.dlg.open, true);
  assert.equal(h.calls.length, 1, "应只发出一次公开心事请求");
  assert.equal(h.calls[0].text, "今晚终于把拖了三周的实验报告写完了。");
  assert.equal(h.calls[0].place, "图书馆");
  assert.equal(h.calls[0].signal instanceof AbortSignal, true, "发布请求必须带独立的取消信号");
  assert.equal(h.calls[0].signal.aborted, false);
  assert.equal(h.pubCount, 0, "识别完成前不应出现星星");
  assert.equal(h.saveCount, 0);
  assert.deepEqual(h.effects, []);

  h.pending[0].resolve({ id: "star-1", content: h.textarea.value });
  await submission;
  await flush();

  assert.equal(h.dlg.open, false, "识别成功后关闭弹层");
  assert.equal(h.pubCount, 1);
  assert.equal(h.priv.length, 1, "勾选同时收藏时写入本地拾光");
  assert.equal(h.priv[0].archived, true);
  assert.equal(h.saveCount, 1);
  assert.equal(h.effects.length, 1);
  assert.equal(h.context.dirty, true);
});

test("识别超时显示「发布失败，请重试」，保留草稿且可重试成功", async () => {
  const h = createWishHarness();
  h.textarea.value = "心情好差，想在这里放一会儿。";
  h.placeSelect.value = "宿舍";
  h.archive.checked = false;

  const { submission } = await h.submit();
  await flush();
  h.pending[0].reject(Object.assign(new Error("等太久了"), { code: "TIMEOUT" }));
  await submission;

  assert.equal(h.dlg.open, true, "失败后弹层应保留提示");
  assert.match(h.dlg.innerHTML, /<h2>发布失败，请重试<\/h2>/);
  assert.match(h.dlg.innerHTML, /识别用时太久，这次没有发布/);
  assert.match(h.dlg.innerHTML, /已终止本次识别/);
  assert.match(h.dlg.innerHTML, /重试发布/);
  assert.equal(h.pubCount, 0, "超时不能提前把星星放进去");
  assert.equal(h.saveCount, 0);
  assert.equal(h.effects.length, 0);

  const retry = h.retryButton.onclick();
  await flush();
  assert.equal(h.calls.length, 2, "点击重试应重新发起一次识别");
  assert.equal(h.calls[1].text, h.textarea.value);
  assert.equal(h.calls[1].place, "宿舍");
  assert.match(h.dlg.innerHTML, /<h2>正在识别<\/h2>/);

  h.pending[1].resolve({ id: "star-2", content: h.textarea.value });
  await retry;
  await flush();
  assert.equal(h.dlg.open, false);
  assert.equal(h.pubCount, 1);
  assert.equal(h.priv.length, 0, "取消勾选时不应收藏到本地拾光");
  assert.equal(h.saveCount, 1);
});

test("取消发布或关闭弹层会中止当前识别，迟到的失败不会弹出错误页", async () => {
  const h = createWishHarness();
  h.textarea.value = "这条内容将在识别中被取消。";
  h.placeSelect.value = "教学楼";
  const { submission: first } = await h.submit();
  await flush();
  const firstSignal = h.calls[0].signal;
  h.cancelButton.onclick();

  assert.equal(firstSignal.aborted, true, "取消发布必须中止当前请求");
  assert.equal(h.dlg.open, false);
  await first;
  await flush();
  assert.equal(h.pubCount, 0);
  assert.equal(h.saveCount, 0);
  assert.doesNotMatch(h.dlg.innerHTML, /发布失败/);

  const { submission: second } = await h.submit();
  await flush();
  const secondSignal = h.calls[1].signal;
  h.dlg.close();

  assert.equal(secondSignal.aborted, true, "直接关闭弹层也必须中止当前请求");
  await second;
  await flush();
  assert.equal(h.pubCount, 0);
  assert.equal(h.saveCount, 0);
});

test("失败后返回修改会恢复原文、地点和收藏选项", async () => {
  const h = createWishHarness();
  const original = "  想把这句原样留下来。<tag>  ";
  h.textarea.value = original;
  h.placeSelect.value = "四牌楼";
  h.archive.checked = false;

  const { submission } = await h.submit();
  await flush();
  h.pending[0].reject(Object.assign(new Error("连不上"), { code: "NETWORK" }));
  await submission;
  assert.match(h.dlg.innerHTML, /发布失败，请重试/);
  assert.doesNotMatch(h.dlg.innerHTML, /已终止本次识别/, "普通网络错误不要伪装成超时");

  const editing = h.editButton.onclick();
  await editing;
  await flush();

  assert.equal(h.textarea.value, original.trim(), "原文不能丢");
  assert.equal(h.placeSelect.value, "四牌楼");
  assert.equal(h.archive.checked, false);
  assert.ok(h.textarea.focusCount >= 1, "回到编辑后应聚焦输入框");
  assert.match(h.dlg.innerHTML, /<form id="draft">/);
});
