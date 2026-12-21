"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { analyzeText, detectRisk, EMOTION_PROFILES } = require("../src/services/analyzer");

test("负面学业表达：有情绪、有主题，但不误报危机", () => {
  const result = analyzeText("明天 C++ 实验和期末机考，真的好焦虑，复习不完了");
  assert.equal(result.polarity, "negative");
  assert.equal(result.dominant, "焦虑");
  assert.ok(result.valence < -0.15);
  assert.ok(result.topics.includes("学业"));
  assert.equal(result.risk.level, 0);
  assert.equal(result.needs_support, false);
});

test("积极表达：valence 为正，情绪为喜悦", () => {
  const result = analyzeText("拿到 offer 了，特别开心，感觉一切值得！");
  assert.equal(result.polarity, "positive");
  assert.ok(result.valence > 0.15);
  assert.equal(result.dominant, "喜悦");
  assert.equal(result.risk.level, 0);
});

test("明确的自伤表达：直接进入危机级别并附支持信息", () => {
  const result = analyzeText("我不想活了，真的撑不下去了");
  assert.equal(result.risk.level, 2);
  assert.equal(result.needs_support, true);
  assert.ok(result.valence <= -0.85);
  assert.ok(result.support);
  assert.ok(result.support.hotlines.some((item) => item.phone === "12356"));
});

test("“想死你了”不是危机表达", () => {
  assert.equal(detectRisk("想死你了，什么时候回来").level, 0);
});

test("否定式表达不误报危机", () => {
  assert.equal(detectRisk("我不想死，我想好好活着").level, 0);
  assert.equal(detectRisk("我不会自杀，只是最近有点撑不住").level, 1);
});

test("“笑死”不触发危机，但保留正向情绪", () => {
  const result = analyzeText("笑死，高数终于过了");
  assert.equal(result.risk.level, 0);
  assert.equal(result.polarity, "positive");
});

test("持续低落表达进入 level 1，而不是 crisis", () => {
  const result = analyzeText("最近一直失眠，好累，没人懂");
  assert.equal(result.risk.level, 1);
  assert.equal(result.needs_support, true);
});

test("分析器返回前端约定的稳定字段", () => {
  const result = analyzeText("今天下雨了");
  for (const key of [
    "valence",
    "arousal",
    "dominant",
    "emotions",
    "polarity",
    "topics",
    "keywords",
    "risk",
    "summary",
    "needs_support",
    "confidence",
  ]) {
    assert.ok(Object.prototype.hasOwnProperty.call(result, key), `missing ${key}`);
  }
  assert.ok(Array.isArray(result.emotions));
  assert.ok(result.valence >= -1 && result.valence <= 1);
  assert.ok(result.arousal >= 0.12 && result.arousal <= 1);
});

test("细分情绪：羞耻 / 委屈 / 麻木 / 释然 都能单独识别", () => {
  assert.equal(analyzeText("被室友当众说了句很丢人的话，社死了。").dominant, "羞耻");
  assert.equal(analyzeText("明明是我做的，功劳全被他拿走了").dominant, "委屈");
  assert.equal(analyzeText("什么都不想干，刷手机到天亮，没感觉了").dominant, "麻木");
  assert.equal(analyzeText("想开了，翻篇了，不纠结了").dominant, "释然");
});

test("校园常见吐槽不再一律判成中性", () => {
  const cases = [
    ["小组作业三个人失踪，只有我一个人在赶，真的很累。", "negative"],
    ["跨校区通勤两个小时，晚上回到宿舍只想躺着，什么都不想说。", "negative"],
    ["跟爸妈打了半小时电话，没敢说这学期挂了一门。", "negative"],
    ["终于把这门课熬过去了，松了一口气。", "positive"],
  ];
  for (const [text, polarity] of cases) {
    const result = analyzeText(text);
    assert.equal(result.polarity, polarity, text);
    assert.notEqual(result.dominant, "平静", text);
  }
});

test("「心情好差」不是「心情好」：日常低落不被拆词拆成喜悦", () => {
  for (const text of ["心情好差", "心情很差", "心情不好", "心情糟透了"]) {
    const result = analyzeText(text);
    assert.equal(result.polarity, "negative", text);
    assert.equal(result.dominant, "悲伤", text);
    assert.ok(result.valence < 0, text);
    assert.equal(result.keywords.includes("心情好"), false, text);
  }
});

test("少量证据不会把 valence 顶到边界，也不会被抹成 0", () => {
  const light = analyzeText("有点累");
  assert.ok(light.valence < -0.1, "应当判为负面");
  assert.ok(light.valence > -0.8, "不该顶到接近 -1");

  const heavy = analyzeText("每天都失眠，好累，撑不住了，讨厌自己，什么都不想做");
  assert.ok(heavy.valence < light.valence, "证据越多应该越负面");
  assert.equal(heavy.risk.level, 1);
});

test("唤醒度跟着情绪类型走，而不是只看感叹号", () => {
  const calm = analyzeText("就这样吧，随便了，我无所谓");
  const angry = analyzeText("凭什么又是我，真的很过分！");
  assert.ok(angry.arousal > calm.arousal);
});

test("词表覆盖：15 类、每类至少 25 个词、总数不少于 500", () => {
  const labels = Object.keys(EMOTION_PROFILES);
  assert.equal(labels.length, 15);

  let total = 0;
  for (const label of labels) {
    const count = EMOTION_PROFILES[label].words.length;
    total += count;
    assert.ok(count >= 25, `「${label}」只有 ${count} 个词，覆盖不足`);
  }
  assert.ok(total >= 500, `词表总数只有 ${total}`);
});

test("长词优先：重叠表达不重复计数", () => {
  const result = analyzeText("一个人吃饭，食堂好吵");
  const soloMatches = result.keywords.filter((word) => word.includes("一个人"));
  assert.equal(soloMatches.length, 1, `重叠词被计了多次：${result.keywords.join("/")}`);
  assert.ok(result.valence > -0.8, `单条孤独表达不该顶到边界：${result.valence}`);
});

test("短词与语境：第一行 / 菜 / 酸奶 / 卷子不误判", () => {
  const code = analyzeText("今天写代码第一行就报错");
  assert.equal(code.polarity, "neutral");
  assert.notEqual(code.dominant, "喜悦");

  const food = analyzeText("食堂的菜有点咸，但酸奶好喝");
  assert.notEqual(food.dominant, "悲伤");
  assert.notEqual(food.dominant, "自卑");

  assert.equal(analyzeText("卷子发下来，分不高").polarity, "neutral");
});

test("否定与减弱：不太累 / 没有不开心不会判反", () => {
  const notTired = analyzeText("我不太累，就是有点困");
  assert.equal(notTired.dominant, "平静");
  assert.ok(notTired.valence >= 0, `「不太累」不该是负面：${notTired.valence}`);

  const doubleNegative = analyzeText("没有不开心，只是有点累");
  assert.notEqual(doubleNegative.dominant, "喜悦", "双重否定不该被当成喜悦");
});

test("dominant 与 emotions[0] 永远一致（15 类抽样）", () => {
  const texts = [
    "今天写代码第一行就报错",
    "食堂的菜有点咸，但酸奶好喝",
    "一个人吃饭，食堂好吵",
    "拿到 offer 了，特别开心",
    "期末机考和实验挤在一起，有点喘不过气",
    "室友帮我带了饭，还挺暖的",
    "想开了，翻篇了，不纠结了",
    "被当众点名批评，好丢人",
    "跟爸妈打电话，没敢说挂科",
    "什么都不想做，刷手机到天亮",
  ];

  for (const text of texts) {
    const result = analyzeText(text);
    assert.equal(result.dominant, result.emotions[0].label, text);
  }
});

test("混合情绪不让喜悦盖过明显的难受", () => {
  const result = analyzeText("拿到offer了，但一想到要去外地就慌");
  assert.equal(result.dominant, "焦虑");
  assert.ok(result.emotions.some((item) => item.label === "焦虑"));
});

test("危机优先：附带「开心」也不能把主导情绪标成喜悦", () => {
  const result = analyzeText("我不想活了，但今天实验做完了，有点开心");
  assert.equal(result.risk.level, 2);
  assert.notEqual(result.dominant, "喜悦");
  assert.equal(result.emotions[0].label, result.dominant);
});
