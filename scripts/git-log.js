"use strict";

/**
 * 重新生成 GIT-LOG.txt（提交记录索引）。
 *
 * 用法：npm run git-log
 * 说明：生成结果只包含运行这一刻已有的提交，所以本文件永远比最新提交“晚一条”；
 * 需要最新列表时直接看 `git log`。
 */

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const log = execFileSync(
  "git",
  ["log", "--pretty=format:%h\t%ad\t%an\t%s", "--date=format:%Y-%m-%d %H:%M:%S %z", "--reverse"],
  { cwd: root, encoding: "utf8" }
).trim();

const branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const head = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const total = execFileSync("git", ["rev-list", "--count", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();

const rows = log.split("\n").map((line, index) => {
  const [hash, date, author, subject] = line.split("\t");
  return `${String(index + 1).padStart(4, " ")}  ${hash}  ${date}  ${author}  ${subject}`;
});

const now = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });

const text = [
  "星语心声 · Git 提交记录",
  `分支: ${branch}`,
  `生成时间: ${now} +08:00`,
  `生成于: ${head}（共 ${total} 个提交）`,
  "",
  "提交列表（按时间正序）:",
  "------------------------------------------------------------",
  ...rows,
  "",
  "------------------------------------------------------------",
  `共 ${total} 个提交。`,
  "说明：本文件是提交材料索引，只包含生成时刻已有的提交；最新历史请使用 `git log`。",
  "      提交后运行 `npm run git-log` 可刷新本文件。",
  "",
].join("\n");

fs.writeFileSync(path.join(root, "GIT-LOG.txt"), text, { encoding: "utf8" });
console.log(`[git-log] 已写入 ${total} 个提交（${head}）`);
