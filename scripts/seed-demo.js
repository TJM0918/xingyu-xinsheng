"use strict";

/**
 * 模拟真实用户，往指定实例写入一批校园心事与漂流信。
 *
 * 每一条使用独立的匿名 UUID（X-Anonymous-Id），所以看起来就是不同同学发的；
 * 不写联系方式、不指向具体的人、不包含危机表达，能通过服务端风控。
 *
 * 用法：
 *   node scripts/seed-demo.js --base https://xingyu-xinsheng.onrender.com          # 预览
 *   node scripts/seed-demo.js --base https://xingyu-xinsheng.onrender.com --apply  # 写入
 *   node scripts/seed-demo.js --base http://127.0.0.1:3000 --posts 5 --letters 2 --apply
 */

const crypto = require("node:crypto");

const args = process.argv.slice(2);
function arg(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

const APPLY = args.includes("--apply");
const BASE = String(arg("--base", process.env.DEMO_BASE_URL || "")).replace(/\/+$/, "");
const POSTS = Number(arg("--posts", 12));
const LETTERS = Number(arg("--letters", 4));

const POSTS_POOL = [
  { content: "图书馆四楼靠窗的位置，今天终于把论文改完了。", sceneTag: "gpa", campusLocation: "library" },
  { content: "实验报告拖了三周，今晚总算交了，感觉整个人轻了一点。", sceneTag: "cpp_lab", campusLocation: "teaching_building" },
  { content: "期末周第二天，咖啡已经不管用了，但看到同桌也在熬，突然没那么孤单。", sceneTag: "final_exam", campusLocation: "library" },
  { content: "今天食堂阿姨多给了一勺菜，心情莫名变好。", sceneTag: "canteen", campusLocation: "canteen" },
  { content: "和室友一起把宿舍大扫除了一遍，累但很解压。", sceneTag: "dorm", campusLocation: "dorm" },
  { content: "投了十几份简历，终于有一个约面试了。", sceneTag: "internship", campusLocation: "unspecified" },
  { content: "第一次去四牌楼，梧桐树比照片里还好看。", sceneTag: "other", campusLocation: "sipailou" },
  { content: "小组作业终于分工清楚了，原来大家不是不愿意，是没好好说。", sceneTag: "group_project", campusLocation: "library" },
  { content: "给家里打电话，妈妈说别太省，挂了以后有点想哭。", sceneTag: "family", campusLocation: "dorm" },
  { content: "操场跑完三圈，脑子里的噪音小了一点。", sceneTag: "other", campusLocation: "sports_field" },
  { content: "保研名单还没出，每天醒来第一件事就是刷新。", sceneTag: "postgrad", campusLocation: "dorm" },
  { content: "今天什么都没做成，但也没有很糟，就这样吧。", sceneTag: "other", campusLocation: "unspecified" },
  { content: "在图书馆睡着了，醒来发现对面同学帮我把台灯调暗了。", sceneTag: "other", campusLocation: "library" },
  { content: "C++ 实验又报错，改到怀疑自己不适合这个专业。", sceneTag: "cpp_lab", campusLocation: "teaching_building" },
  { content: "和喜欢的人一起去食堂吃了顿饭，普通的一顿，但我记了很久。", sceneTag: "relationship", campusLocation: "canteen" },
  { content: "终于把拖了很久的体测跑完了，虽然成绩一般。", sceneTag: "other", campusLocation: "sports_field" },
  { content: "社团开会开到十点，回宿舍的路上有点空。", sceneTag: "club", campusLocation: "unspecified" },
  { content: "今天出分了，比预期好一点，先允许自己高兴五分钟。", sceneTag: "final_exam", campusLocation: "library" },
  { content: "跨校区通勤两个小时，晚上回去只想躺着。", sceneTag: "shuttle", campusLocation: "unspecified" },
  { content: "室友半夜还在打游戏，我戴着耳塞也睡不着。", sceneTag: "dorm", campusLocation: "dorm" },
];

const LETTERS_POOL = [
  "如果你也常在图书馆待到闭馆，记得给自己留一盏回宿舍的灯。",
  "今天在食堂看到一个很像你的人，突然想起一些旧事。祝你一切都好。",
  "最近有点撑不住，但还是想跟捡到这封信的人说一句：辛苦了。",
  "下雨天别忘了带伞。没带也没关系，淋一点雨不会怎么样。",
  "如果你正在等一个结果，希望它来的时候，你刚好有空高兴。",
  "第一次给陌生人写信，不知道说什么，就祝你今晚睡个好觉。",
  "今天在操场走了很久，想明白一件事：可以先不急着变好。",
  "如果你也一个人吃饭，别觉得奇怪，食堂里很多人都这样。",
];

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function uuid() {
  return crypto.randomUUID();
}

async function call(path, { method = "GET", body } = {}) {
  const headers = { "X-Anonymous-Id": uuid() };
  if (body) headers["Content-Type"] = "application/json";

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  if (!BASE) {
    console.error("[中止] 需要 --base（例如 https://xingyu-xinsheng.onrender.com）。");
    process.exitCode = 1;
    return;
  }

  const posts = POSTS_POOL.slice(0, Math.max(0, POSTS));
  const letters = LETTERS_POOL.slice(0, Math.max(0, LETTERS));

  console.log(`目标实例: ${BASE}`);
  console.log(`计划写入: 心事 ${posts.length} 条 / 漂流信 ${letters.length} 封`);
  for (const item of posts) console.log(`  · ${item.content}`);
  for (const content of letters) console.log(`  · [信] ${content}`);

  if (!APPLY) {
    console.log("\n[预览结束] 未写入。确认后加 --apply。");
    return;
  }

  let postOk = 0;
  let letterOk = 0;
  const failures = [];

  for (const item of posts) {
    try {
      const { status, payload } = await call("/api/treeholes", {
        method: "POST",
        body: {
          content: item.content,
          isPublic: true,
          mode: "public",
          sceneTag: item.sceneTag,
          campusLocation: item.campusLocation,
        },
      });
      if (status === 201) {
        postOk += 1;
        console.log(`[心事] 201 ${payload.data?.id || ""}  ${item.content.slice(0, 20)}…`);
      } else {
        failures.push(`心事 ${status} ${payload.error?.code || ""} ${payload.error?.message || ""}`);
      }
    } catch (error) {
      failures.push(`心事 请求失败: ${error.message}`);
    }
    await sleep(350);
  }

  for (const content of letters) {
    try {
      const { status, payload } = await call("/api/mailbox", {
        method: "POST",
        body: { content },
      });
      if (status === 201) {
        letterOk += 1;
        console.log(`[漂流信] 201 ${payload.data?.id || ""}  ${content.slice(0, 20)}…`);
      } else {
        failures.push(`信件 ${status} ${payload.error?.code || ""} ${payload.error?.message || ""}`);
      }
    } catch (error) {
      failures.push(`信件 请求失败: ${error.message}`);
    }
    await sleep(350);
  }

  console.log(`\n[完成] 心事 ${postOk}/${posts.length}，漂流信 ${letterOk}/${letters.length}`);
  if (failures.length) {
    console.log("失败明细：");
    for (const line of failures) console.log(`  - ${line}`);
  }
}

main().catch((error) => {
  console.error("[失败]", error?.message || error);
  process.exitCode = 1;
});
