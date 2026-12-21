"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const root = path.join(__dirname, "..", "seu-echo");
const sources = ["api.js", "records.js", "vault.js", "extras.js"].map((name) => ({
  name,
  code: fs.readFileSync(path.join(root, name), "utf8"),
}));
const META_KEY = "seu.aurora.1";
const VAULT_KEY = "seu.aurora.vault.v1";

class MemoryStorage {
  constructor(initial = {}) {
    this.map = new Map(Object.entries(initial));
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
  dump() { return [...this.map.values()].join("\n"); }
}

function oldEntry(text, extra = {}) {
  return {
    time: Date.parse("2026-12-20T12:00:00+08:00"),
    text,
    place: "我的手记",
    v: 0,
    a: 0.5,
    mine: true,
    tone: -1,
    dom: "",
    col: "#dbeaff",
    responses: [],
    day: "2026-12-20",
    ...extra,
  };
}

function loadPage(storage) {
  const note = { textContent: "", style: {} };
  const lab = { classList: { add() {}, remove() {}, toggle() {} } };
  const dlg = { open: false, innerHTML: "", addEventListener() {}, close() {}, showModal() {} };
  const generic = { classList: lab.classList, style: {}, focus() {}, addEventListener() {}, textContent: "" };
  const context = {
    console,
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    btoa,
    atob,
    Promise,
    Date,
    JSON,
    Math,
    String,
    Number,
    Object,
    Array,
    Error,
    setTimeout(fn, ms) {
      const timer = setTimeout(fn, ms);
      timer.unref?.();
      return timer;
    },
    clearTimeout,
    localStorage: storage,
    dlg,
    found: {},
    touches: new Map(),
    addEventListener() {},
    q(selector) {
      if (selector === ".note") return note;
      if (selector === "#lab") return lab;
      return generic;
    },
  };
  vm.createContext(context);
  for (const { name, code } of sources) {
    vm.runInContext(code, context, { filename: `seu-echo/${name}` });
  }
  return {
    context,
    storage,
    priv: () => vm.runInContext("priv", context),
  };
}

test("首次设密码：旧版明文手记迁入 AES-GCM 密文，原存档不再保留正文", async () => {
  const legacy = JSON.stringify({
    welcome: "2026-12-20",
    tips: { lake: true },
    copy: false,
    hiddenMail: ["mail-1"],
    priv: [oldEntry("旧版明文手记：只有我知道"), { mine: false, text: "不属于本人的记录" }],
  });
  const storage = new MemoryStorage({ [META_KEY]: legacy });
  const page = loadPage(storage);

  assert.equal(page.context.vaultExists(), false);
  assert.equal(page.context.vaultUnlocked(), false);
  assert.equal(page.priv().length, 0, "设置密码前不应把手记加载到页面内存");

  await page.context.vaultSetup("my-journal-pass-2026");

  assert.equal(page.context.vaultUnlocked(), true);
  assert.equal(page.priv().length, 1);
  assert.equal(page.priv()[0].text, "旧版明文手记：只有我知道");

  const rawVault = storage.getItem(VAULT_KEY);
  const envelope = JSON.parse(rawVault);
  assert.equal(envelope.v, 1);
  assert.equal(envelope.kdf, "PBKDF2-SHA256");
  assert.equal(envelope.iterations, 310000);
  assert.ok(envelope.salt.length >= 16 && envelope.iv.length >= 12 && envelope.data.length > 30);
  assert.equal(rawVault.includes("旧版明文手记"), false, "密文里不能出现明文正文");
  assert.equal(rawVault.includes("my-journal-pass-2026"), false, "存储里不能出现密码");
  assert.equal(storage.getItem(META_KEY).includes("旧版明文手记"), false, "旧存档里的明文必须清掉");

  const meta = JSON.parse(storage.getItem(META_KEY));
  assert.equal(Object.prototype.hasOwnProperty.call(meta, "priv"), false);
  assert.equal(meta.welcome, "2026-12-20", "普通界面状态继续保留");
  assert.deepEqual(meta.hiddenMail, ["mail-1"]);
  assert.equal(storage.dump().includes("my-journal-pass-2026"), false);
});

test("刷新后默认上锁：错密码解不开，正确密码恢复；新增手记只以密文保存", async () => {
  const storage = new MemoryStorage();
  storage.setItem(META_KEY, JSON.stringify({ welcome: "2026-12-20", tips: {}, copy: true, hiddenMail: [] }));
  const first = loadPage(storage);
  await first.context.vaultSetup("open-sesame-88");
  const original = oldEntry("第一篇加密手记");
  first.priv().push(original);
  await first.context.save();
  await first.context.vaultFlush();
  const rawBefore = storage.getItem(VAULT_KEY);
  assert.equal(rawBefore.includes("第一篇加密手记"), false);

  // 模拟刷新：重新加载脚本，内存里的密钥和手记都清空。
  const second = loadPage(storage);
  assert.equal(second.context.vaultExists(), true);
  assert.equal(second.context.vaultUnlocked(), false);
  assert.equal(second.priv().length, 0);

  const wrong = await second.context.vaultUnlock("not-the-password");
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, "WRONG_PASSWORD");
  assert.equal(second.context.vaultUnlocked(), false);
  assert.equal(second.priv().length, 0);

  const right = await second.context.vaultUnlock("open-sesame-88");
  assert.equal(right.ok, true);
  assert.equal(second.context.vaultUnlocked(), true);
  assert.equal(second.priv().length, 1);
  assert.equal(second.priv()[0].text, "第一篇加密手记");

  const secondEntry = oldEntry("第二篇加密手记", { day: "2026-12-21" });
  second.priv().push(secondEntry);
  // 连续保存要按顺序落盘；每次随机 IV，即使内容相同密文也应不同。
  const saving = second.context.save();
  const afterPush = JSON.stringify(second.priv().filter((x) => x.mine));
  assert.equal(afterPush.includes("第二篇加密手记"), true);
  await saving;
  await second.context.vaultFlush();
  const rawAfter = storage.getItem(VAULT_KEY);
  assert.notEqual(rawAfter, rawBefore);
  assert.equal(rawAfter.includes("第二篇加密手记"), false);
  assert.equal(storage.getItem(META_KEY).includes("第二篇加密手记"), false);

  await second.context.save();
  await second.context.vaultFlush();
  assert.notEqual(storage.getItem(VAULT_KEY), rawAfter, "同一份内容再次保存也应使用新的随机 IV");

  const third = loadPage(storage);
  assert.equal((await third.context.vaultUnlock("open-sesame-88")).ok, true);
  assert.equal(third.priv().map((x) => x.text).join("|"), "第一篇加密手记|第二篇加密手记");
});

test("手动上锁会清空页面里的明文；密文被篡改时无法解锁", async () => {
  const storage = new MemoryStorage();
  storage.setItem(META_KEY, JSON.stringify({ welcome: "2026-12-20", tips: {}, copy: true, hiddenMail: [] }));
  const page = loadPage(storage);
  await page.context.vaultSetup("lock-me-please");
  page.priv().push(oldEntry("上锁前的秘密"));
  await page.context.save();
  await page.context.vaultFlush();
  assert.equal(page.priv().length, 1);

  page.context.vaultLock();
  assert.equal(page.context.vaultUnlocked(), false);
  assert.equal(page.priv().length, 0, "上锁后内存里不应继续保留正文");
  assert.equal((await page.context.vaultUnlock("lock-me-please")).ok, true);
  assert.equal(page.priv()[0].text, "上锁前的秘密");

  const envelope = JSON.parse(storage.getItem(VAULT_KEY));
  envelope.data = (envelope.data[0] === "A" ? "B" : "A") + envelope.data.slice(1);
  storage.setItem(VAULT_KEY, JSON.stringify(envelope));
  const tampered = loadPage(storage);
  const result = await tampered.context.vaultUnlock("lock-me-please");
  assert.equal(result.ok, false);
  assert.equal(tampered.priv().length, 0, "认证标签校验失败时不能放出半截明文");
});

test("已存在保险箱时不接受重复设置密码；损坏的存档保持锁定", async () => {
  const storage = new MemoryStorage();
  storage.setItem(META_KEY, JSON.stringify({ welcome: "2026-12-20", tips: {}, copy: true, hiddenMail: [] }));
  const page = loadPage(storage);
  await page.context.vaultSetup("first-password");
  await assert.rejects(page.context.vaultSetup("attacker-password"), /VAULT_ALREADY_EXISTS/);
  assert.equal((await loadPage(storage).context.vaultUnlock("first-password")).ok, true);

  const broken = new MemoryStorage({ [VAULT_KEY]: "{not-json" });
  const brokenPage = loadPage(broken);
  assert.equal(brokenPage.context.vaultExists(), true);
  assert.equal(brokenPage.context.vaultUnlocked(), false);
  assert.equal((await brokenPage.context.vaultUnlock("anything")).code, "CORRUPT");
});
