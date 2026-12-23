"use strict";

const config = require("./config");
const { connectDatabase, disconnectDatabase } = require("./config/database");
const { createApp } = require("./app");
const { runEmotionBackfill } = require("./services/backfill");
const { purgeExpiredPublicStars } = require("./services/starLifecycle");
const Treehole = require("./models/Treehole");
const Resonance = require("./models/Resonance");
const Mailbox = require("./models/Mailbox");

let server = null;
let shuttingDown = false;
let expirySweepTimer = null;
const EXPIRY_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

// 一次性清理：删除所有正文含 syx（不区分大小写）的心事、漂流信/回信及关联共鸣。
// 执行后立即撤回本段代码。
const SYX_CONTENT_FILTER = { content: { $regex: "syx", $options: "i" } };

async function deleteMailboxTree(threadIds, replyIds) {
  const conditions = [];
  if (threadIds.length) conditions.push({ threadId: { $in: threadIds } });
  if (replyIds.length) conditions.push({ _id: { $in: replyIds } });
  if (!conditions.length) return 0;
  const result = await Mailbox.deleteMany(conditions.length === 1 ? conditions[0] : { $or: conditions });
  return result.deletedCount || 0;
}

async function purgeSyxData() {
  const [treeholes, mailboxes] = await Promise.all([
    Treehole.find(SYX_CONTENT_FILTER).select("_id").lean(),
    Mailbox.find(SYX_CONTENT_FILTER).select("_id threadId parentId").lean(),
  ]);

  const treeholeIds = treeholes.map((doc) => doc._id);
  const rootThreadIds = mailboxes
    .filter((doc) => !doc.parentId || String(doc._id) === String(doc.threadId))
    .map((doc) => doc.threadId);
  const matchedReplyIds = mailboxes
    .filter((doc) => doc.parentId && String(doc._id) !== String(doc.threadId))
    .map((doc) => doc._id);

  // 匹配回信的下级回复一并移除，避免留下孤立节点；根信被删时整段对话一并移除。
  const replyIds = [...matchedReplyIds];
  let frontier = replyIds.slice();
  while (frontier.length) {
    const children = await Mailbox.find({ parentId: { $in: frontier } })
      .select("_id")
      .lean();
    const next = [];
    for (const child of children) {
      if (!replyIds.some((id) => String(id) === String(child._id))) {
        replyIds.push(child._id);
        next.push(child._id);
      }
    }
    frontier = next;
  }

  const [stars, resonances, letters] = await Promise.all([
    treeholeIds.length
      ? Treehole.deleteMany({ _id: { $in: treeholeIds } })
      : { deletedCount: 0 },
    treeholeIds.length
      ? Resonance.deleteMany({ treeholeId: { $in: treeholeIds } })
      : { deletedCount: 0 },
    deleteMailboxTree([...new Set(rootThreadIds)], replyIds),
  ]);

  console.info(
    `[syx-cleanup] 已删除含 syx 的心事 ${stars.deletedCount || 0} 条、关联共鸣 ${resonances.deletedCount || 0} 条、信件/回信 ${letters} 封`
  );
}

function sweepExpiredStars() {
  purgeExpiredPublicStars()
    .then(({ deleted, resonances }) => {
      if (deleted || resonances) {
        console.info(`[star-expiry] 清理过期公开心事 ${deleted} 条、关联共鸣 ${resonances} 条`);
      }
    })
    .catch((error) => console.warn("[star-expiry] 清理失败：", error.message));
}

function startExpirySweep() {
  if (expirySweepTimer) return;
  sweepExpiredStars();
  expirySweepTimer = setInterval(sweepExpiredStars, EXPIRY_SWEEP_INTERVAL_MS);
  expirySweepTimer.unref?.();
}

async function start() {
  const app = createApp();
  server = app.listen(config.port);

  await new Promise((resolve, reject) => {
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    const onError = (error) => {
      server.off("listening", onListening);
      reject(error);
    };
    server.once("listening", onListening);
    server.once("error", onError);
  });

  console.info(
    `[server] 星语心声 API 已启动：http://127.0.0.1:${config.port} (${config.env})`
  );

  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;

  server.on("error", (error) => {
    console.error("[server] listen error:", error);
  });

  // 先监听端口、再连库：Mongo 抖动时健康检查能明确返回 503（db: connecting），
  // 而不是让部署平台看到「端口没打开」这种更难排查的失败。
  connectWithRetry();

  return server;
}

function connectWithRetry(attempt = 0) {
  connectDatabase()
    .then(() => {
      console.info("[mongo] 数据库已就绪");
      purgeSyxData().catch((error) =>
        console.error("[syx-cleanup] 清理失败：", error.message)
      );
      // 查询过滤负责到点立即不可见；定时清理再把过期的公开心事与共鸣从库里真正删掉。
      startExpirySweep();
      // 历史数据回填：不阻塞启动，失败只记日志。
      if (config.env !== "test") {
        runEmotionBackfill()
          .then((summary) => {
            if (summary?.skipped) console.info(`[backfill] 跳过：${summary.skipped}`);
          })
          .catch((error) => console.error("[backfill] 未处理异常：", error.message));
      }
    })
    .catch((error) => {
      const delay = Math.min(30000, 2000 * 2 ** Math.min(attempt, 3));
      console.error(
        `[mongo] 连接失败（第 ${attempt + 1} 次）：${error.message}；${Math.round(delay / 1000)} 秒后重试`
      );
      if (!shuttingDown) setTimeout(() => connectWithRetry(attempt + 1), delay);
    });
}

async function stop(signal = "manual") {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`[server] shutting down (${signal})...`);
  if (expirySweepTimer) {
    clearInterval(expirySweepTimer);
    expirySweepTimer = null;
  }

  if (server) {
    await new Promise((resolve) => server.close(() => resolve()));
    server = null;
  }
  await disconnectDatabase();
}

if (require.main === module) {
  start().catch((error) => {
    console.error("[server] 启动失败：", error);
    process.exitCode = 1;
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      stop(signal)
        .then(() => process.exit(0))
        .catch((error) => {
          console.error("[server] 关闭失败：", error);
          process.exit(1);
        });
    });
  }

  process.on("unhandledRejection", (reason) => {
    console.error("[process] unhandled rejection:", reason);
  });
  process.on("uncaughtException", (error) => {
    console.error("[process] uncaught exception:", error);
    stop("uncaughtException").finally(() => process.exit(1));
  });
}

module.exports = { start, stop };
