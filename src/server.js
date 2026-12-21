"use strict";

const config = require("./config");
const { connectDatabase, disconnectDatabase } = require("./config/database");
const { createApp } = require("./app");
const { runEmotionBackfill } = require("./services/backfill");
const { purgeExpiredPublicStars } = require("./services/starLifecycle");
const Treehole = require("./models/Treehole");
const Resonance = require("./models/Resonance");

let server = null;
let shuttingDown = false;
let expirySweepTimer = null;
const EXPIRY_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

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

// 一次性清理：应用所有者确认删除这条公开心事，执行后本次提交会立即撤回。
async function deleteOwnerRequestedRecord() {
  const doc = await Treehole.findOneAndDelete({
    _id: "6b28f086b7b85928c4f00190",
    content: /^轻轻的我走了，/,
  });
  if (!doc) return;
  await Resonance.deleteMany({ treeholeId: doc._id });
  console.info(`[owner-cleanup] 已按所有者要求删除公开心事 ${doc._id}`);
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
      deleteOwnerRequestedRecord().catch((error) =>
        console.error("[owner-cleanup] 删除失败：", error.message)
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
