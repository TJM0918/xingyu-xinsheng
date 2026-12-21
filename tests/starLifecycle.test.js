"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  PUBLIC_STAR_TTL_DAYS,
  PUBLIC_STAR_TTL_MS,
  publicStarCutoff,
  publicStarPublishRange,
  activePublicStarFilter,
  ownerVisibleTreeholeFilter,
  isExpiredPublicStar,
} = require("../src/services/starLifecycle");

const DAY = 24 * 60 * 60 * 1000;

test("公开星星期限固定为 10 天，截止点从展示时间 publishAt 起算", () => {
  assert.equal(PUBLIC_STAR_TTL_DAYS, 10);
  assert.equal(PUBLIC_STAR_TTL_MS, 10 * DAY);

  const now = new Date("2026-12-21T12:00:00.000Z");
  assert.equal(publicStarCutoff(now).toISOString(), "2026-12-11T12:00:00.000Z");
  const range = publicStarPublishRange(now);
  assert.equal(range.$lte.getTime(), now.getTime());
  assert.equal(range.$gte.toISOString(), "2026-12-11T12:00:00.000Z");

  const filter = activePublicStarFilter(now);
  assert.equal(filter.isPublic, true);
  assert.equal(filter.status, "active");
  assert.deepEqual(filter.publishAt, range);
});

test("恰好 10 天仍可见，超过 10 天才算过期；私密记录永不过期", () => {
  const now = new Date("2026-12-21T12:00:00.000Z");
  const at = (offsetMs) => ({ isPublic: true, publishAt: new Date(now.getTime() - offsetMs) });

  assert.equal(isExpiredPublicStar(at(10 * DAY), now), false, "恰好 10 天不属于「大于 10 天」");
  assert.equal(isExpiredPublicStar(at(10 * DAY + 1), now), true);
  assert.equal(isExpiredPublicStar(at(9 * DAY), now), false);
  assert.equal(isExpiredPublicStar({ isPublic: true, publishAt: new Date(now.getTime() + DAY) }, now), false);
  assert.equal(isExpiredPublicStar({ isPublic: false, publishAt: new Date(now.getTime() - 99 * DAY) }, now), false);

  const ownerFilter = ownerVisibleTreeholeFilter("owner-id", now);
  assert.equal(ownerFilter.anonymousId, "owner-id");
  assert.deepEqual(ownerFilter.$or, [
    { isPublic: false },
    { isPublic: true, publishAt: { $gte: new Date(now.getTime() - 10 * DAY) } },
  ]);
});
