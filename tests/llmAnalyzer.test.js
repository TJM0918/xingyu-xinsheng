"use strict";

// 模型输出一律当不可信数据：这里的用例全部用假 fetch，不打真实网络。
process.env.NODE_ENV = "test";
process.env.AUDIT_HMAC_SECRET = "test-audit-secret";
process.env.LLM_BASE_URL = "https://llm.test/v1";
process.env.LLM_API_KEY = "test-key";
process.env.LLM_MODEL = "test-model";
process.env.ANALYZER_MODE = "auto";

const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const { analyzeSmart, normalizeLlmResult, extractContent } = require("../src/services/llmAnalyzer");

const realFetch = global.fetch;
let calls = [];

function mockLlm(reply) {
  calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, body: options?.body ? JSON.parse(options.body) : null });
    if (reply instanceof Error) throw reply;
    return reply;
  };
}

function okReply(obj) {
  return {
    ok: true,
    json: async () => ({ choices: [{ message: { content: JSON.stringify(obj) } }] }),
  };
}

const VALID = {
  dominant: "委屈",
  emotions: [
    { label: "委屈", score: 0.82 },
    { label: "愤怒", score: 0.55 },
  ],
  valence: -0.62,
  arousal: 0.58,
  polarity: "negative",
  topics: ["人际"],
};

beforeEach(() => {
  calls = [];
});

afterEach(() => {
  global.fetch = realFetch;
});

test("模型给出合法结果时采用模型的情绪标签", async () => {
  // 词表会把这句判成别的，模型判成委屈
  mockLlm(okReply(VALID));
  const result = await analyzeSmart("明明是我做的，功劳全被他拿走了");

  assert.equal(result.provider, "llm");
  assert.equal(result.dominant, "委屈");
  assert.equal(result.valence, -0.62);
  assert.equal(result.arousal, 0.58);
  assert.equal(result.polarity, "negative");
  assert.deepEqual(
    result.emotions.map((e) => e.label),
    ["委屈", "愤怒"]
  );
  assert.equal(calls.length, 1, "应该只请求一次模型");
  // 温度必须是 0，判情绪要稳定复现
  assert.equal(calls[0].body.temperature, 0);
  assert.equal(calls[0].body.model, "test-model");
});

test("危机内容不请求模型，直接由本地规则判定并返回", async () => {
  mockLlm(okReply({ ...VALID, dominant: "平静", valence: 0.5, polarity: "positive" }));
  const result = await analyzeSmart("我不想活了，真的撑不下去了");

  assert.equal(result.risk.level, 2, "危机等级必须由本地规则给出");
  assert.equal(result.provider, "lexicon");
  assert.equal(calls.length, 0, "危机内容不应该发给模型");
  assert.equal(result.needs_support, true);
});

test("模型不可用时回退词表，不抛错", async () => {
  mockLlm(new Error("network down"));
  const result = await analyzeSmart("烦死了，气死我了");

  assert.equal(result.provider, "lexicon");
  assert.equal(result.dominant, "愤怒");
  assert.ok(result.risk, "回退后仍然要带风险信息");
});

test("模型返回非 JSON 时回退词表", async () => {
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: "我觉得这句话有点难过" } }] }),
  });
  const result = await analyzeSmart("烦死了，气死我了");
  assert.equal(result.provider, "lexicon");
  assert.equal(result.dominant, "愤怒");
});

test("HTTP 5xx 时回退词表", async () => {
  global.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
  const result = await analyzeSmart("烦死了，气死我了");
  assert.equal(result.provider, "lexicon");
});

test("模型给出白名单外的标签时回退词表", async () => {
  mockLlm(okReply({ ...VALID, dominant: "emo" }));
  const result = await analyzeSmart("烦死了，气死我了");
  assert.equal(result.provider, "lexicon", "不在 15 类里的标签一律不采信");
});

test("模型给出越界的数值时回退词表", async () => {
  mockLlm(okReply({ ...VALID, valence: 8, arousal: -3 }));
  const result = await analyzeSmart("烦死了，气死我了");
  assert.equal(result.provider, "lexicon", "越界数值一律不采信");
});

test("normalizeLlmResult：主导情绪补进情绪列表，且最多 3 条", () => {
  const normalized = normalizeLlmResult({
    dominant: "羞耻",
    emotions: [
      { label: "委屈", score: 0.9 },
      { label: "愤怒", score: 0.8 },
      { label: "悲伤", score: 0.7 },
    ],
    valence: -0.5,
    arousal: 0.5,
    polarity: "negative",
    topics: ["人际", "人际", "校园"],
  });

  assert.equal(normalized.dominant, "羞耻");
  assert.ok(normalized.emotions.some((e) => e.label === "羞耻"), "主导情绪必须在列表里");
  assert.ok(normalized.emotions.length <= 3);
  assert.deepEqual(normalized.topics, ["人际", "校园"], "主题去重");
});

test("normalizeLlmResult：缺字段或类型不对直接判 null", () => {
  assert.equal(normalizeLlmResult(null), null);
  assert.equal(normalizeLlmResult({}), null);
  assert.equal(normalizeLlmResult({ dominant: "喜悦" }), null, "缺 valence/arousal/polarity");
  assert.equal(
    normalizeLlmResult({ dominant: "喜悦", valence: 0.5, arousal: 0.5, polarity: "正面" }),
    null,
    "polarity 只接受三个英文枚举"
  );
});

test("extractContent：兼容代码块、数组分段与前后废话", () => {
  const fenced = extractContent({
    choices: [{ message: { content: '```json\n{"dominant":"喜悦"}\n```' } }],
  });
  assert.deepEqual(JSON.parse(fenced), { dominant: "喜悦" });

  const arrayed = extractContent({
    choices: [{ message: { content: [{ text: '{"dominant":' }, { text: '"悲伤"}' }] } }],
  });
  assert.deepEqual(JSON.parse(arrayed), { dominant: "悲伤" });

  const chatty = extractContent({
    choices: [{ message: { content: '好的，结果如下：{"dominant":"平静"} 以上。' } }],
  });
  assert.deepEqual(JSON.parse(chatty), { dominant: "平静" });

  assert.equal(extractContent({ choices: [] }), "");
});

test("调用方取消时立即中止上游模型请求并回退词表", async () => {
  let upstreamSignal;
  global.fetch = (url, options) => {
    upstreamSignal = options.signal;
    return new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    });
  };

  const controller = new AbortController();
  const started = Date.now();
  const pending = analyzeSmart("烦死了，气死我了", { signal: controller.signal });
  setTimeout(() => controller.abort(), 20);
  const result = await pending;

  assert.equal(result.provider, "lexicon");
  assert.equal(upstreamSignal.aborted, true, "上游 fetch 的 signal 也应被中止");
  assert.ok(Date.now() - started < 1000, "不应等到默认的模型超时");
});

test("ANALYZER_MODE=lexicon 时完全不请求模型", async () => {
  // 单独起一个进程验证，因为 config 在 require 时就冻结了
  const { execFileSync } = require("node:child_process");
  const out = execFileSync(
    process.execPath,
    [
      "-e",
      `
      process.env.NODE_ENV='test';
      process.env.AUDIT_HMAC_SECRET='test-audit-secret';
      process.env.LLM_BASE_URL='https://llm.test/v1';
      process.env.LLM_API_KEY='k';
      process.env.LLM_MODEL='m';
      process.env.ANALYZER_MODE='lexicon';
      let called=false;
      global.fetch=async()=>{called=true;throw new Error('should not be called')};
      const {analyzeSmart}=require(${JSON.stringify(require("node:path").resolve(__dirname, "../src/services/llmAnalyzer"))});
      analyzeSmart('烦死了，气死我了').then(r=>console.log(JSON.stringify({provider:r.provider,called})));
      `,
    ],
    { encoding: "utf8" }
  );
  const result = JSON.parse(out.trim());
  assert.equal(result.provider, "lexicon");
  assert.equal(result.called, false, "lexicon 模式绝对不能请求模型");
});
