"use strict";

/**
 * 回填历史树洞的情绪坐标（treehole.analysis）。
 *
 * 背景：analysis 是情绪二维布点之后新增的字段。此前的记录没有它，
 * 实时星图会退回到 positive/negative/neutral 三档坐标，星星仍然挤在三个点上。
 * 这个脚本按 content 重新跑一遍分析器并回填，不动 emotion / intensity（那是用户发布时的选择）。
 *
 * 用法：
 *   node scripts/reanalyze.js                    # 预演，只报告不改库
 *   node scripts/reanalyze.js --apply            # 真正写库
 *   node scripts/reanalyze.js --all --apply      # 连已有 analysis 的记录也重算
 *   node scripts/reanalyze.js --public-only --limit 100 --apply
 *
 * 生产环境（NODE_ENV=production）必须额外加 --yes，避免误连线上库。
 */

const mongoose = require("mongoose");
const Treehole = require("../src/models/Treehole");
const { analyzeText, ANALYZER_VERSION, withSpread } = require("../src/services/analyzer");
const { connectDatabase, disconnectDatabase } = require("../src/config/database");
const config = require("../src/config");

const args = new Set(process.argv.slice(2));
const APPLY = args.has("--apply");
const FORCE_ALL = args.has("--all");
const PUBLIC_ONLY = args.has("--public-only");
const CONFIRM = args.has("--yes");
const LIMIT = (() => {
  const raw = process.argv.find((item) => item.startsWith("--limit="));
  const value = raw ? Number(raw.split("=")[1]) : 0;
  return Number.isFinite(value) && value > 0 ? value : 0;
})();

function describe(label, value) {
  return `${label}: ${value}`;
}

function bump(map, key) {
  map.set(key, (map.get(key) || 0) + 1);
}

function topEntries(map, size = 5) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, size)
    .map(([label, count]) => `${label}×${count}`)
    .join("  ");
}

async function main() {
  if (config.env === "production" && APPLY && !CONFIRM) {
    console.error(
      "[中止] 当前 NODE_ENV=production，写库需要显式确认：\n" +
        "  node scripts/reanalyze.js --apply --yes\n" +
        "（建议先不加 --apply 跑一次预演，确认影响范围）"
    );
    process.exitCode = 1;
    return;
  }

  const filter = {};
  if (!FORCE_ALL) {
    filter.$and = [
      {
        $or: [
          { analysis: { $exists: false } },
          { "analysis.version": { $ne: ANALYZER_VERSION } },
        ],
      },
      // 与启动回填保持一致：默认不覆盖模型判过的记录
      { "analysis.provider": { $ne: "llm" } },
    ];
  }
  if (PUBLIC_ONLY) filter.isPublic = true;

  console.log("================================================");
  console.log("  星语心声 · 情绪坐标回填");
  console.log(`  目标库  ${config.mongoUri.replace(/\/\/[^@]*@/, "//***@")}`);
  console.log(`  模式    ${APPLY ? "写库" : "预演（不改库）"}`);
  console.log(`  范围    ${FORCE_ALL ? "全部记录" : `分析器 v${ANALYZER_VERSION} 之前的结果`}${PUBLIC_ONLY ? " · 只要公开" : ""}${LIMIT ? ` · 上限 ${LIMIT}` : ""}`);
  console.log("================================================");

  await connectDatabase();

  const query = Treehole.find(filter).select("content emotion intensity analysis isPublic").sort({ createdAt: 1 });
  if (LIMIT) query.limit(LIMIT);
  const docs = await query.lean();

  console.log(describe("待处理", `${docs.length} 条`));
  if (!docs.length) {
    console.log("没有需要回填的记录。");
    await disconnectDatabase();
    return;
  }

  const beforeLabels = new Map();
  const afterLabels = new Map();
  let changed = 0;
  const operations = [];
  const samples = [];

  for (const doc of docs) {
    const analysis = withSpread(doc.content, analyzeText(doc.content));
    const previous = doc.analysis || null;

    if (previous) bump(beforeLabels, previous.dominant || "未知");
    else bump(beforeLabels, "（无 analysis）");
    bump(afterLabels, analysis.dominant);

    const same =
      previous &&
      previous.dominant === analysis.dominant &&
      Math.abs((previous.valence ?? 0) - analysis.valence) < 0.005 &&
      Math.abs((previous.arousal ?? 0) - analysis.arousal) < 0.005;

    if (same) continue;
    changed += 1;

    if (samples.length < 8) {
      samples.push(
        `  ${String(doc.content).slice(0, 24)}…  ` +
          `${previous ? `${previous.dominant} ${previous.valence}/${previous.arousal}` : "无"} → ` +
          `${analysis.dominant} ${analysis.valence}/${analysis.arousal}`
      );
    }

    operations.push({
      updateOne: {
        filter: { _id: doc._id },
        update: {
          $set: {
            analysis: {
              version: ANALYZER_VERSION,
              provider: "lexicon",
              valence: analysis.valence,
              arousal: analysis.arousal,
              dominant: analysis.dominant,
              polarity: analysis.polarity,
              emotions: analysis.emotions.slice(0, 3).map(({ label, score }) => ({ label, score })),
            },
          },
        },
      },
    });
  }

  console.log(describe("会更新", `${changed} 条`));
  console.log(describe("情绪分布（前）", topEntries(beforeLabels) || "无"));
  console.log(describe("情绪分布（后）", topEntries(afterLabels) || "无"));

  if (samples.length) {
    console.log("--- 抽样变化 ---");
    for (const line of samples) console.log(line);
  }

  if (!APPLY) {
    console.log("\n[预演结束] 未写入任何数据。确认无误后加 --apply 执行。");
    await disconnectDatabase();
    return;
  }

  if (operations.length) {
    const result = await Treehole.bulkWrite(operations, { ordered: false });
    console.log(describe("已写入", `${result.modifiedCount} 条`));
  }

  await disconnectDatabase();
  console.log("[完成] 情绪坐标已回填；前端接入后即可看到新的布点。");
}

main().catch(async (error) => {
  console.error("[失败]", error?.message || error);
  try {
    await disconnectDatabase();
  } catch {
    /* 忽略关闭时的二次错误 */
  }
  process.exitCode = 1;
});
