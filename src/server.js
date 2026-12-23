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

// 一次性清理：移除此前 seed-demo 写入线上的测试心事与漂流信，执行后立即撤回本段代码。
const SEEDED_TEST_STARS = [
  ["6b2791ebc32fd2920a950365", "图书馆四楼靠窗的位置，今天终于把论文改完了。"],
  ["6b2791efc32fd2920a950366", "实验报告拖了三周，今晚总算交了，感觉整个人轻了一点。"],
  ["6b2791f4c32fd2920a950367", "期末周第二天，咖啡已经不管用了，但看到同桌也在熬，突然没那么孤单。"],
  ["6b2791fac32fd2920a950368", "今天食堂阿姨多给了一勺菜，心情莫名变好。"],
  ["6b2791ffc32fd2920a950369", "和室友一起把宿舍大扫除了一遍，累但很解压。"],
  ["6b279204c32fd2920a95036a", "投了十几份简历，终于有一个约面试了。"],
  ["6b279207c32fd2920a95036b", "第一次去四牌楼，梧桐树比照片里还好看。"],
  ["6b27920cc32fd2920a95036c", "小组作业终于分工清楚了，原来大家不是不愿意，是没好好说。"],
  ["6b27920fc32fd2920a95036d", "给家里打电话，妈妈说别太省，挂了以后有点想哭。"],
  ["6b279215c32fd2920a95036e", "操场跑完三圈，脑子里的噪音小了一点。"],
  ["6b279219c32fd2920a95036f", "保研名单还没出，每天醒来第一件事就是刷新。"],
  ["6b27921dc32fd2920a950370", "今天什么都没做成，但也没有很糟，就这样吧。"],
];
const SEEDED_TEST_LETTERS = [
  ["6b27921ec32fd2920a950371", "如果你也常在图书馆待到闭馆，记得给自己留一盏回宿舍的灯。"],
  ["6b27921ec32fd2920a950373", "今天在食堂看到一个很像你的人，突然想起一些旧事。祝你一切都好。"],
  ["6b279220c32fd2920a950375", "最近有点撑不住，但还是想跟捡到这封信的人说一句：辛苦了。"],
  ["6b279221c32fd2920a950377", "下雨天别忘了带伞。没带也没关系，淋一点雨不会怎么样。"],
];

async function purgeSeededTestData() {
  const starIds = SEEDED_TEST_STARS.map(([id]) => id);
  const letterIds = SEEDED_TEST_LETTERS.map(([id]) => id);
  const expectedStars = new Map(SEEDED_TEST_STARS);
  const expectedLetters = new Map(SEEDED_TEST_LETTERS);

  const [stars, letters] = await Promise.all([
    Treehole.find({ _id: { $in: starIds } }).select("_id content isPublic").lean(),
    Mailbox.find({ _id: { $in: letterIds } }).select("_id content isPool").lean(),
  ]);

  const mismatched =
    stars.some((doc) => !doc.isPublic || expectedStars.get(String(doc._id)) !== doc.content) ||
    letters.some((doc) => !doc.isPool || expectedLetters.get(String(doc._id)) !== doc.content);
  if (mismatched) {
    console.warn("[seed-cleanup] ID 与预期正文不匹配，已放弃清理");
    return;
  }

  const [resonances, deletedStars, deletedLetters] = await Promise.all([
    Resonance.deleteMany({ treeholeId: { $in: starIds } }),
    Treehole.deleteMany({ _id: { $in: starIds } }),
    Mailbox.deleteMany({ threadId: { $in: letterIds } }),
  ]);
  console.info(
    `[seed-cleanup] 已清理测试心事 ${deletedStars.deletedCount} 条、关联共鸣 ${resonances.deletedCount} 条、漂流信及回信 ${deletedLetters.deletedCount} 封`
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
      purgeSeededTestData().catch((error) =>
        console.error("[seed-cleanup] 清理失败：", error.message)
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
