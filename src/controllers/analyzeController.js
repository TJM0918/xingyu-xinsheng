"use strict";

const config = require("../config");
const { analyzeSmart } = require("../services/llmAnalyzer");

async function analyze(req, res) {
  const started = process.hrtime.bigint();
  // 配了 LLM 就让模型判情绪；危机等级仍由本地规则给出，模型无权放行
  const controller = new AbortController();
  const abortOnClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on("close", abortOnClose);
  let data;
  try {
    data = await analyzeSmart(req.validated.body.text, { signal: controller.signal });
  } finally {
    res.off("close", abortOnClose);
  }
  if (controller.signal.aborted || res.destroyed) return;

  const latencyMs = Number(process.hrtime.bigint() - started) / 1e6;

  // 与现有前端契约保持一致：payload.data + payload.meta.mode。
  res.json({
    ok: true,
    data,
    meta: {
      mode: data.provider === "llm" ? "llm" : "local",
      provider: data.provider,
      latency_ms: Math.round(latencyMs * 10) / 10,
      version: config.version,
      persisted: false,
    },
  });
}

module.exports = { analyze };
