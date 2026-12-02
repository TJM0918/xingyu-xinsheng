"use strict";

const mongoose = require("mongoose");
const Treehole = require("../models/Treehole");
const { analyzeText } = require("./analyzer");
const config = require("../config");

/**
 * 启动时回填历史树洞的情绪坐标。
 *
 * 为什么放在启动里：线上是免费实例，没有 Shell / One-Off Jobs 可跑脚本，
 * 而分析器本身就跑在服务进程里、也拿得到 MONGODB_URI —— 让服务自己补最省事。
 *
 * 约束：
 * - 只处理缺少 analysis 的记录，幂等；
 * - 完成后写 migrations 标记，之后的启动直接跳过；
 * - 失败只记日志，绝不阻塞启动（健康检查必须先能过）；
 * - AUTO_BACKFILL=0 可关闭，测试环境自动跳过。
 */

const MIGRATION_ID = "emotion-analysis-v2";
const BATCH_SIZE = 200;

function migrationsCollection() {
  return mongoose.connection.collection("migrations");
}

async function alreadyApplied() {
  const doc = await migrationsCollection().findOne({ _id: MIGRATION_ID });
  return Boolean(doc);
}

async function markApplied(summary) {
  await migrationsCollection().updateOne(
    { _id: MIGRATION_ID },
    { $set: { ...summary, appliedAt: new Date() } },
    { upsert: true }
  );
}

function toAnalysis(analysis) {
  return {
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

  try {
    if (await alreadyApplied()) return { skipped: "already-applied" };
  } catch (error) {
    logger.warn("[backfill] 读取迁移标记失败，本次跳过：", error.message);
    return { skipped: "marker-unavailable" };
  }

  let scanned = 0;
  let updated = 0;
  let failed = 0;
  const labels = new Map();

  try {
    while (true) {
      const docs = await Treehole.find({ analysis: { $exists: false } })
        .select("content")
        .sort({ createdAt: 1 })
        .limit(BATCH_SIZE)
        .lean();

      if (!docs.length) break;
      scanned += docs.length;

      const operations = [];
      for (const doc of docs) {
        try {
          const analysis = analyzeText(doc.content);
          labels.set(analysis.dominant, (labels.get(analysis.dominant) || 0) + 1);
          operations.push({
            updateOne: {
              filter: { _id: doc._id, analysis: { $exists: false } },
              update: { $set: { analysis: toAnalysis(analysis) } },
            },
          });
        } catch (error) {
          failed += 1;
          logger.warn("[backfill] 单条分析失败：", doc._id, error.message);
        }
      }

      if (operations.length) {
        const result = await Treehole.bulkWrite(operations, { ordered: false });
        const modified = result.modifiedCount || 0;
        updated += modified;
        // 一条都没写进去说明记录被并发改过，避免死循环
        if (modified === 0) break;
      }

      if (docs.length < BATCH_SIZE) break;
    }

    await markApplied({ scanned, updated, failed, labels: Object.fromEntries(labels) });
    logger.info(
      `[backfill] 情绪坐标回填完成：扫描 ${scanned} 条，写入 ${updated} 条，失败 ${failed} 条`
    );
    return { scanned, updated, failed };
  } catch (error) {
    // 不写标记：下次启动会重试，只处理仍缺少 analysis 的记录
    logger.error("[backfill] 回填中断：", error.message);
    return { scanned, updated, failed, error: error.message };
  }
}

module.exports = { runEmotionBackfill, MIGRATION_ID };
