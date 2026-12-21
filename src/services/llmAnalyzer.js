"use strict";

const config = require("../config");
const { analyzeText, EMOTION_PROFILES } = require("./analyzer");

/**
 * 让模型判情绪，词表退居「安全网」。
 *
 * 分工是硬性的：
 * - 危机（risk.level === 2）永远由本地规则判定。模型超时、报错、抽风都不能让
 *   一句话被放行 —— 这是安全底线，不是性能取舍。
 * - 情绪标签、valence / arousal 交给模型，因为词表的短词误命中（「第一行」被判喜悦）
 *   靠加词修不干净。
 * - 模型不可用、超时、返回不合法时，整段回退本地词表，接口永远有结果。
 *
 * 模型输出一律当不可信数据：只接受白名单里的 15 个标签和确定范围内的数值。
 */

const LABELS = Object.freeze(Object.keys(EMOTION_PROFILES));
const LABEL_SET = new Set(LABELS);
const POLARITIES = new Set(["positive", "negative", "neutral"]);

const SYSTEM_PROMPT = [
  "你是一个中文情绪分析器。只输出 JSON 对象，不要输出任何解释、标点或代码块。",
  "字段：",
  '  "dominant": 从这 15 个标签里选一个最贴切的：' + LABELS.join("、"),
  '  "emotions": 最多 3 个 { "label": 同上白名单, "score": 0~1 }，按分数从高到低，不要编造不在白名单里的标签',
  '  "valence": -1 到 1 的小数，越负面越接近 -1，越正面越接近 1，中性为 0',
  '  "arousal": 0 到 1 的小数，越激动、越紧绷越接近 1，越平静越接近 0',
  '  "polarity": "positive" | "negative" | "neutral"',
  '  "topics": 最多 3 个，从 学业、人际、恋爱、家庭、就业、经济、健康、自我、校园 里选',
  "判断要点：",
  "1. 先看整句的意思，不要因为出现某个词就下结论。例如「算了」在「算了算了，翻篇了」里是释然，在「无所谓了」里是麻木。",
  "2. 「第一」「过了」这类词后面接具体名词时（第一行、过了很久）不表示喜悦。",
  "3. 一句话里可以有两种情绪，都写进 emotions。",
  "4. 若文字表达出自我伤害或轻生的意图，polarity 给 negative、valence 不高于 -0.85，dominant 在焦虑/悲伤/麻木里选。",
].join("\n");

function clampNumber(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

/**
 * 允许模型略微超出边界（浮点误差、四舍五入），但离谱值一律判为不可信 ——
 * valence 给 8 这种输出说明模型没在按格式走，不能拿它去染色。
 */
function withinRange(value, min, max, tolerance) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min - tolerance && n <= max + tolerance;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** 从模型回复里取正文，兼容字符串、数组分段与 ```json 代码块。 */
function extractContent(payload) {
  const choice = payload?.choices?.[0];
  const raw = choice?.message?.content ?? choice?.text;
  let text = "";
  if (typeof raw === "string") text = raw;
  else if (Array.isArray(raw)) text = raw.map((p) => (typeof p === "string" ? p : p?.text || "")).join("");
  text = text.trim();
  if (!text) return "";
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  return text;
}

/**
 * 校验并规整模型输出。任何一项不合法都返回 null —— 宁可回退词表，
 * 也不要拿一个半对不对的结果去染色、去算坐标。
 */
function normalizeLlmResult(raw) {
  if (!raw || typeof raw !== "object") return null;

  const dominant = String(raw.dominant || "").trim();
  if (!LABEL_SET.has(dominant)) return null;

  if (!withinRange(raw.valence, -1, 1, 0.5)) return null;
  if (!withinRange(raw.arousal, 0, 1, 0.2)) return null;
  const valence = clampNumber(raw.valence, -1, 1);
  const arousal = clampNumber(raw.arousal, 0.12, 1);

  const polarity = String(raw.polarity || "").trim();
  if (!POLARITIES.has(polarity)) return null;

  const emotions = Array.isArray(raw.emotions)
    ? raw.emotions
        .filter((item) => item && LABEL_SET.has(String(item.label || "").trim()))
        .map((item) => ({
          label: String(item.label).trim(),
          score: clampNumber(item.score, 0, 1),
        }))
        .filter((item) => item.score !== null)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((item) => ({ label: item.label, score: round2(item.score) }))
    : [];

  // 主导情绪必须在情绪列表里，否则详情面板会自相矛盾
  if (emotions.length && !emotions.some((item) => item.label === dominant)) {
    emotions.unshift({ label: dominant, score: round2(Math.min(1, (emotions[0]?.score ?? 0.5) + 0.05)) });
    emotions.splice(3);
  }

  const topics = Array.isArray(raw.topics)
    ? [...new Set(raw.topics.map((t) => String(t || "").trim()).filter(Boolean))].slice(0, 3)
    : [];

  return {
    dominant,
    emotions: emotions.length ? emotions : [{ label: dominant, score: 0.6 }],
    valence: round2(valence),
    arousal: round2(arousal),
    polarity,
    topics,
  };
}

async function requestLlmAnalysis(text, signal) {
  if (signal?.aborted) return null;

  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timer = setTimeout(() => controller.abort(), config.analyzer.llmTimeoutMs);

  try {
    const response = await fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.llm.apiKey}`,
      },
      body: JSON.stringify({
        model: config.llm.model,
        // 判情绪要稳定复现，不要发挥
        temperature: 0,
        max_tokens: 400,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: text },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;

    const payload = await response.json();
    const content = extractContent(payload);
    if (!content) return null;

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      return null;
    }
    return normalizeLlmResult(parsed);
  } catch {
    // 超时、断网、配额用尽 —— 都走本地兜底，不把错误抛给发布流程
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

function buildSummary(dominant, topics) {
  const topic = topics && topics.length ? topics[0] : "";
  const tail = topic && topic !== "其他" ? `，和${topic}有关` : "";
  return `像是${dominant}${tail}。不需要马上变好。`;
}

/**
 * 把模型结果与本地规则合成最终分析。
 * 危机等级、关键词、主题一律以本地规则为准（模型只能在情绪标签上说话）。
 */
function merge(base, llm) {
  const topics = llm.topics && llm.topics.length ? llm.topics : base.topics;
  return {
    ...base,
    valence: llm.valence,
    arousal: llm.arousal,
    dominant: llm.dominant,
    emotions: llm.emotions,
    polarity: llm.polarity,
    topics,
    summary: base.risk.level === 2 ? base.summary : buildSummary(llm.dominant, topics),
    // 模型给了完整标签，置信度按"领先第二名多少"折算，比原来的词表置信度更有意义
    confidence: round2(
      Math.min(0.92, 0.45 + (llm.emotions[0].score - (llm.emotions[1]?.score ?? 0)) * 0.6)
    ),
    provider: "llm",
  };
}

function llmReady() {
  return Boolean(
    config.analyzer.mode === "auto" && config.llm.enabled && config.llm.baseUrl && config.llm.apiKey && config.llm.model
  );
}

/**
 * 对外唯一入口。永远返回与 analyzeText 同形状的结果，永远不会抛错。
 * 返回体额外带 provider（"llm" | "lexicon"）便于排查到底谁算的。
 */
async function analyzeSmart(rawText, { signal } = {}) {
  const base = analyzeText(rawText);

  // 危机优先，且不接受任何"模型说没事"的翻案
  if (base.risk.level === 2) return { ...base, provider: "lexicon" };
  if (!llmReady() || signal?.aborted) return { ...base, provider: "lexicon" };

  const llm = await requestLlmAnalysis(rawText, signal);
  if (!llm) return { ...base, provider: "lexicon" };

  return merge(base, llm);
}

module.exports = {
  analyzeSmart,
  normalizeLlmResult,
  extractContent,
};
