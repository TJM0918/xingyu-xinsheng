"use strict";

/** 永不返回 null/undefined 的字符串，适合做日志字段。 */
function cleanLogValue(value, max = 120) {
  if (typeof value !== "string") return "";
  return value.replace(/[\r\n\t]/g, " ").slice(0, max);
}

module.exports = { cleanLogValue };
