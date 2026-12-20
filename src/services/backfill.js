"use strict";

const Treehole = require("../models/Treehole");
const { analyzeText, ANALYZER_VERSION, withSpread } = require("./analyzer");
const config = require("../config");

/**
 * 启动时回填/重算历史树洞的情绪坐标。
 *
 * 为什么放在启动里：线上是免费实例，没有 Shell / One-Off Jobs 可跑脚本，
 * 而分析器本身就跑在服务进程里、也拿得到 MONGODB_URI —— 让服务自己补最省事。
 *
 * 判定依据是「记录上的分析器版本」而不是一次性标记：
 * 词表或打分公式一改，把 ANALYZER_VERSION +1，下次部署就会自动重算全部记录。
 *
 * 约束：
 * - 只处理版本不一致的记录（含从未分析过的），幂等；
 * - 失败只记日志，绝不阻塞启动（健康检查必须先能过）；
 * - AUTO_BACKFILL=0 可关闭，测试环境自动跳过。
 */

const BATCH_SIZE = 200;

function staleFilter() {
  return {
    $and: [
      {
        $or: [
          { analysis: { $exists: false } },
          { "analysis.version": { $ne: ANALYZER_VERSION } },
        ],
      },
      // 模型判过的结果比词表准：版本升级也不要拿词表覆盖它。
      { "analysis.provider": { $ne: "llm" } },
    ],
  };
}

function toAnalysis(analysis) {
  return {
    version: ANALYZER_VERSION,
    provider: "lexicon",
    valence: analysis.valence,
    arousal: analysis.arousal,
    dominant: analysis.dominant,
    polarity: analysis.polarity,
    emotions: (analysis.emotions || []).slice(0, 3).map(({ label, score }) => ({ label, score })),
  };
}

async function runEmotionBackfill({ logger = console } = {}) {
  if (config.env === "test") return { skipped: "test-env" };
  if (process.env.AUTO_BACKFILL === "0") return { skipped: "disabled" };

  let scanned = 0;
  let updated = 0;
  let failed = 0;
  const labels = new Map();

  try {
    while (true) {
      const docs = await Treehole.find(staleFilter())
        .select("content")
        .sort({ createdAt: 1 })
        .limit(BATCH_SIZE)
        .lean();

      if (!docs.length) break;
      scanned += docs.length;

      const operations = [];
      for (const doc of docs) {
        try {
          const analysis = withSpread(doc.content, analyzeText(doc.content));
          labels.set(analysis.dominant, (labels.get(analysis.dominant) || 0) + 1);
          operations.push({
            updateOne: {
              filter: { _id: doc._id, ...staleFilter() },
              update: { $set: { analysis: toAnalysis(analysis) } },
            },
          });
        } catch (error) {
          failed += 1;
          logger.warn("[backfill] 单条分析失败：", doc._id, error.message);
        }
      }

      if (!operations.length) break;

      const result = await Treehole.bulkWrite(operations, { ordered: false });
      const modified = result.modifiedCount || 0;
      updated += modified;
      // 一条都没写进去说明记录被并发改过，避免死循环
      if (modified === 0) break;

      if (docs.length < BATCH_SIZE) break;
    }

    if (scanned > 0) {
      logger.info(
        `[backfill] 情绪坐标 v${ANALYZER_VERSION} 回填完成：扫描 ${scanned} 条，写入 ${updated} 条，失败 ${failed} 条`
      );
      logger.info(`[backfill] 分布：${[...labels.entries()].map(([k, v]) => `${k}×${v}`).join("  ")}`);
    }
    return { version: ANALYZER_VERSION, scanned, updated, failed };
  } catch (error) {
    // 版本号没写进去：下次启动会重试，只处理仍不一致的记录
    logger.error("[backfill] 回填中断：", error.message);
    return { version: ANALYZER_VERSION, scanned, updated, failed, error: error.message };
  }
}

module.exports = { runEmotionBackfill };
