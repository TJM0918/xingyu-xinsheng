"use strict";

const Treehole = require("../models/Treehole");
const Resonance = require("../models/Resonance");

/** 公开心事的展示期限：从实际公开时间（publishAt）起算的 10 天。 */
const PUBLIC_STAR_TTL_DAYS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const PUBLIC_STAR_TTL_MS = PUBLIC_STAR_TTL_DAYS * DAY_MS;

function publicStarCutoff(now = new Date()) {
  return new Date(new Date(now).getTime() - PUBLIC_STAR_TTL_MS);
}

/** publishAt ∈ [now - 10天, now]：已到公开时间且尚未过期。 */
function publicStarPublishRange(now = new Date()) {
  const at = new Date(now);
  return { $gte: publicStarCutoff(at), $lte: at };
}

/** 还在星海里显示的公开心事。 */
function activePublicStarFilter(now = new Date()) {
  return {
    isPublic: true,
    status: "active",
    publishAt: publicStarPublishRange(now),
  };
}

/** 本人列表：私密记录和未来定时始终可见，已过期的公开星星不再返回。 */
function ownerVisibleTreeholeFilter(ownerId, now = new Date()) {
  return {
    anonymousId: ownerId,
    status: "active",
    $or: [
      { isPublic: false },
      { isPublic: true, publishAt: { $gte: publicStarCutoff(now) } },
    ],
  };
}

function isExpiredPublicStar(doc, now = new Date()) {
  return Boolean(
    doc?.isPublic &&
      doc.publishAt &&
      new Date(doc.publishAt).getTime() < publicStarCutoff(now).getTime()
  );
}

/**
 * 真正清掉已过期的公开心事及其共鸣；私密树洞没有展示期限，不受影响。
 * 返回本次清理数量，调用方负责捕获异常（清理失败不能影响正常请求）。
 */
async function purgeExpiredPublicStars(now = new Date()) {
  const cutoff = publicStarCutoff(now);
  const expired = await Treehole.find({
    isPublic: true,
    publishAt: { $lt: cutoff },
  })
    .select("_id")
    .lean();
  if (!expired.length) return { deleted: 0, resonances: 0 };

  const ids = expired.map((doc) => doc._id);
  const [stars, resonances] = await Promise.all([
    Treehole.deleteMany({
      _id: { $in: ids },
      isPublic: true,
      publishAt: { $lt: cutoff },
    }),
    Resonance.deleteMany({ treeholeId: { $in: ids } }),
  ]);
  return {
    deleted: stars.deletedCount || 0,
    resonances: resonances.deletedCount || 0,
  };
}

module.exports = {
  PUBLIC_STAR_TTL_DAYS,
  PUBLIC_STAR_TTL_MS,
  publicStarCutoff,
  publicStarPublishRange,
  activePublicStarFilter,
  ownerVisibleTreeholeFilter,
  isExpiredPublicStar,
  purgeExpiredPublicStars,
};
