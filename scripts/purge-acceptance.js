"use strict";

/**
 * 清理线上验收留下的示例数据。
 *
 * 识别规则：正文包含「线上验收」「线上回归」或「验收漂流」。
 * 默认只预览；写库需要 --apply，生产环境还要求 --yes。
 *
 * 用法：
 *   MONGODB_URI="mongodb+srv://..." node scripts/purge-acceptance.js
 *   MONGODB_URI="mongodb+srv://..." NODE_ENV=production node scripts/purge-acceptance.js --apply --yes
 *
 * 只会删除匹配的树洞、这些树洞的共鸣、匹配的漂流信（以及它们的一级回信），
 * 不动其他用户内容，也不动审核日志。
 */

const { MongoClient } = require("mongodb");

const args = new Set(process.argv.slice(2));
const APPLY = args.has("--apply");
const CONFIRM = args.has("--yes");
const IS_PROD = process.env.NODE_ENV === "production";

const MARKER_FILTER = { content: { $regex: "线上验收|线上回归|验收漂流" } };

function maskUri(uri) {
  return String(uri).replace(/\/\/[^@]*@/, "//***@");
}

function short(text, size = 42) {
  return String(text || "").replace(/\s+/g, " ").slice(0, size);
}

function dbNameFromUri(uri) {
  try {
    const url = new URL(
      String(uri).replace(/^mongodb\+srv:\/\//, "https://").replace(/^mongodb:\/\//, "http://")
    );
    return decodeURIComponent(url.pathname.replace(/^\//, "")) || null;
  } catch {
    return null;
  }
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("[中止] 需要 MONGODB_URI（Atlas 连接串）。不会读取项目里的 .env。");
    process.exitCode = 1;
    return;
  }
  if (IS_PROD && APPLY && !CONFIRM) {
    console.error("[中止] 生产环境写库需要显式确认：加 --yes。");
    process.exitCode = 1;
    return;
  }

  const client = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = client.db(process.env.MONGODB_DB || dbNameFromUri(uri) || "xingyu_xinsheng");

  try {
    const treeholes = db.collection("treeholes");
    const mailboxes = db.collection("mailboxes");
    const resonances = db.collection("resonances");

    const treeholeDocs = await treeholes
      .find(MARKER_FILTER)
      .project({ content: 1, isPublic: 1, createdAt: 1 })
      .toArray();

    const mailboxDocs = await mailboxes
      .find(MARKER_FILTER)
      .project({ content: 1, isPool: 1, parentId: 1, threadId: 1, createdAt: 1 })
      .toArray();

    console.log("目标库:", maskUri(uri));
    console.log(`命中树洞: ${treeholeDocs.length} 条`);
    for (const doc of treeholeDocs) {
      console.log(`  - ${doc._id}  ${doc.isPublic ? "公开" : "私密"}  ${short(doc.content)}`);
    }
    console.log(`命中漂流信: ${mailboxDocs.length} 封`);
    for (const doc of mailboxDocs) {
      console.log(`  - ${doc._id}  ${doc.isPool ? "漂流池" : "定向"}  ${short(doc.content)}`);
    }

    // 只删这些信的一级回信；同一 thread 里无关内容保持原样。
    const mailboxIds = mailboxDocs.map((doc) => doc._id);
    const replyDocs = mailboxIds.length
      ? await mailboxes
          .find({ parentId: { $in: mailboxIds } })
          .project({ content: 1 })
          .toArray()
      : [];

    const treeholeIds = treeholeDocs.map((doc) => doc._id);
    const resonanceCount = treeholeIds.length
      ? await resonances.countDocuments({ treeholeId: { $in: treeholeIds } })
      : 0;

    console.log(
      `将删除: 树洞 ${treeholeIds.length} 条、共鸣 ${resonanceCount} 条、漂流信 ${mailboxIds.length} 封、一级回信 ${replyDocs.length} 封`
    );

    if (!APPLY) {
      console.log("\n[预览结束] 未修改任何数据。确认后加 --apply（生产再加 --yes）。");
      return;
    }

    const [resonanceResult, treeholeResult, mailboxResult, replyResult] = await Promise.all([
      treeholeIds.length ? resonances.deleteMany({ treeholeId: { $in: treeholeIds } }) : { deletedCount: 0 },
      treeholeIds.length ? treeholes.deleteMany({ _id: { $in: treeholeIds } }) : { deletedCount: 0 },
      mailboxIds.length ? mailboxes.deleteMany({ _id: { $in: mailboxIds } }) : { deletedCount: 0 },
      mailboxIds.length ? mailboxes.deleteMany({ parentId: { $in: mailboxIds } }) : { deletedCount: 0 },
    ]);

    console.log("\n[完成] 已删除：");
    console.log(`  树洞 ${treeholeResult.deletedCount} 条`);
    console.log(`  共鸣 ${resonanceResult.deletedCount} 条`);
    console.log(`  漂流信 ${mailboxResult.deletedCount} 封`);
    console.log(`  一级回信 ${replyResult.deletedCount} 封`);

    const left = await treeholes.countDocuments(MARKER_FILTER);
    const leftMail = await mailboxes.countDocuments(MARKER_FILTER);
    console.log(`剩余匹配：树洞 ${left} 条 / 信箱 ${leftMail} 封`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error("[失败]", error?.message || error);
  process.exitCode = 1;
});
