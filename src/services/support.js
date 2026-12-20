"use strict";

const config = require("../config");

/**
 * 危机支持卡片。只提供“此刻先保证安全”的信息，不做诊断、不承诺疗效。
 * 联系方式以学校最新通知为准，可通过环境变量覆盖。
 */
function buildCrisisSupport() {
  return {
    kind: "crisis_support",
    title: "你现在可能真的挺难受的",
    message:
      "不用自己硬撑着。要是这会儿觉得快控制不住、可能会伤害到自己，先别一个人待着，赶紧找个信得过的人陪着，或者直接打 120、去最近的医院急诊。",
    actions: [
      "先放下手机，走到有人的地方去，找个人直接说一句“我现在状态不太好”。",
      "要是情况很紧急，别犹豫，直接打 110 或 120。",
      "不用等到真扛不住了才去找人帮，现在觉得难受就已经够了。",
    ],
    hotlines: [
      {
        name: "全国统一心理援助热线",
        phone: "12356",
        note: "全年响应，24 小时",
      },
      {
        name: "江苏省大学生心理热线",
        phone: "025-58255200",
        note: "24 小时公益热线",
      },
      {
        name: "东南大学校内 24 小时热线",
        phone: config.support.campusHotline,
        note: "夜间心理危机支持",
      },
    ],
    campus: {
      name: config.support.campusName,
      phone: config.support.campusPhone,
      note: config.support.campusNote,
    },
    disclaimer:
      "星语心声不是心理咨询或医疗平台，这些信息替代不了专业帮助，只是希望你真需要的时候能很快找到人。",
  };
}

function buildSupportResources() {
  return {
    title: "要是这会儿心里不太好受",
    message: "哪怕只是觉得有点撑不住，也完全可以找人聊聊，打个电话也没什么。",
    hotlines: buildCrisisSupport().hotlines,
    campus: buildCrisisSupport().campus,
    disclaimer: buildCrisisSupport().disclaimer,
  };
}

module.exports = { buildCrisisSupport, buildSupportResources };
