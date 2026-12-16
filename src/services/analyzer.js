"use strict";

const { buildCrisisSupport } = require("./support");

/**
 * 一个刻意保持“保守”的中文规则分析器：
 * - 只做情绪/主题粗分，不做心理诊断；
 * - 危机识别优先于情绪识别；
 * - 即使模型不可用，/api/analyze 也永远有结果。
 *
 * 第二版把“中性”收窄：常见校园表达、网络用语、程度副词、否定结构都进入词表，
 * 让「小组作业全是我一个人干」这类句子能落到具体情绪，而不是一律 neutral。
 */

const EMOTION_PROFILES = Object.freeze({
  焦虑: {
    polarity: -0.62,
    arousal: 0.72,
    words: [
      "焦虑", "紧张", "担心", "压力", "害怕", "不安", "心慌", "发抖", "慌乱",
      "考砸", "挂科", "来不及", "ddl", "DDL", "deadline", "内耗", "内卷", "卷",
      "期末", "考试", "机考", "复习", "绩点", "保研", "考研", "答辩", "实验",
      "竞赛", "怕", "不敢", "慌", "急", "催", "赶due", "赶作业", "通宵",
      "做不完", "背不完", "刷不完", "崩了", "要炸了", "顶不住", "来不及了",
      "没敢", "挂了一门", "补考", "重修", "赶不上", "卷不过", "怕挂", "悬了",
      "没考好", "考不好", "没发挥", "考崩", "挂科了", "考不过",
      "开题", "查重", "复试", "面试", "上岸", "名额", "排名", "绩点线",
    ],
  },
  悲伤: {
    polarity: -0.80,
    arousal: 0.44,
    words: [
      "难过", "伤心", "失落", "想哭", "哭了", "眼泪", "心痛", "遗憾", "难受",
      "emo", "分手", "失望", "失去", "低落", "破防", "委屈巴巴", "心碎",
      "伤心欲绝", "抑郁", "低沉", "沮丧", "崩溃", "绝望", "没希望", "灰心",
      "丧", "好丧", "心累", "酸", "鼻子酸", "哭了一场", "哭到", "悲伤",
    ],
  },
  愤怒: {
    polarity: -0.70,
    arousal: 0.88,
    words: [
      "生气", "愤怒", "讨厌", "恶心", "凭什么", "无语", "烦死", "气死", "离谱",
      "过分", "火大", "恼火", "不公平", "憋屈", "受不了", "忍不了", "吐槽",
      "什么鬼", "服了", "真行", "呵呵", "sb", "SB", "傻逼", "坑", "被坑",
      "甩锅", "白嫖", "白干", "气疯", "血压", "气到", "想骂人", "骂人",
      "烦", "烦躁", "闹心", "吵", "被迫", "又来了", "摆脸色",
    ],
  },
  委屈: {
    polarity: -0.66,
    arousal: 0.56,
    words: [
      "委屈", "不甘心", "不公平", "被冤枉", "背锅", "凭什么是我", "没人理解",
      "被误解", "解释不清", "白费", "白付出", "付出没有回报", "凭什么",
      "被忽视", "被无视", "被冷落", "被排挤", "被针对", "吃力不讨好",
      "我一个人", "只有我", "全是我", "明明", "凭什么我",
    ],
  },
  孤独: {
    polarity: -0.72,
    arousal: 0.34,
    words: [
      "孤独", "一个人", "没人", "寂寞", "融不进去", "格格不入", "被孤立",
      "没人懂", "没朋友", "孤零零", "空荡荡", "shy", "社恐", "i人",
      "插不上话", "边缘人", "透明人", "无人可说", "没有可以说话的人",
      "宿舍只有我", "一个人吃饭", "一个人自习", "一个人过",
    ],
  },
  疲惫: {
    polarity: -0.52,
    arousal: 0.24,
    words: [
      "累", "疲惫", "好困", "熬夜", "通宵", "麻了", "撑不住", "没力气",
      "提不起", "消耗", "睡不着", "困", "倦", "筋疲力尽", "硬撑", "扛不住",
      "困死", "累死", "疲", "乏", "没精神", "起不来", "不想动", "瘫",
      "透支", "连轴转", "满课", "早八", "赶车", "通勤", "搬砖",
      "折腾", "熬", "开会", "一晚上", "硬熬",
      "不想上课", "不想上班", "上不下去", "学不下去", "提不起劲",
    ],
  },
  麻木: {
    polarity: -0.44,
    arousal: 0.14,
    words: [
      "麻木", "没感觉", "空空的", "无所谓", "随便吧", "算了", "就这样吧",
      "摆烂", "躺平", "摆", "烂", "浑浑噩噩", "行尸走肉", "没情绪",
      "不知道自己想要什么", "什么都提不起兴趣", "没劲", "没意思", "无聊",
      "机械", "重复", "日复一日", "照旧",
      "刷手机", "提不起兴趣", "麻木了", "无感",
    ],
  },
  迷茫: {
    polarity: -0.40,
    arousal: 0.40,
    words: [
      "迷茫", "不知道", "没方向", "困惑", "怎么办", "未来", "意义", "无措",
      "看不清", "走一步看一步", "选什么", "要不要", "该不该", "纠结",
      "犹豫", "拿不定主意", "十字路口", "岔路", "前途", "出路", "何去何从",
      "不知道自己适合", "想不明白", "想不通",
    ],
  },
  自卑: {
    polarity: -0.74,
    arousal: 0.46,
    words: [
      "废物", "自卑", "不如", "配不上", "差劲", "丢人", "没用", "讨厌自己",
      "失败", "不够好", "比不上", "很差", "垃圾", "菜", "fw", "FW",
      "废物一个", "我不行", "我做不到", "拖后腿", "拉胯", "丢脸",
      "低人一等", "没脸", "自己很差", "看不起自己", "自卑感",
    ],
  },
  羞耻: {
    polarity: -0.68,
    arousal: 0.62,
    words: [
      "丢脸", "尴尬", "社死", "羞耻", "难为情", "不好意思", "脸红",
      "被当场", "当众", "出丑", "翻车", "社死现场", "没脸见人",
      "恨不得钻地缝", "抬不起头", "丢死人了",
    ],
  },
  喜悦: {
    polarity: 0.84,
    arousal: 0.64,
    words: [
      "开心", "高兴", "快乐", "幸福", "太好了", "激动", "满足", "值得",
      "上岸", "过了", "夸", "成功", "拿到", "不错", "顺利", "惊喜", "幸运",
      "笑死", "哈哈哈", "爽", "棒", "赞", "牛", "牛逼", "绝了", "好耶",
      "太棒了", "爱了", "喜欢", "开森", "美滋滋", "起飞", "赢了", "通过",
      "满分", "第一", "拿到offer", "发工资", "放假", "回家",
    ],
  },
  释然: {
    polarity: 0.56,
    arousal: 0.28,
    words: [
      "释然", "放下", "想开了", "看开了", "算了算了", "没关系", "不纠结了",
      "接受了", "和解", "过去就过去", "翻篇", "轻松", "松口气", "松了口气",
      "终于", "熬过来了", "缓过来", "好起来了", "没那么糟", "还行吧",
      "还行", "总算", "放下心", "熬过去", "总算熬",
    ],
  },
  期待: {
    polarity: 0.52,
    arousal: 0.54,
    words: [
      "期待", "盼望", "希望", "憧憬", "马上", "等着", "回家", "想去", "盼着",
      "约好", "准备去", "快到了", "等不及", "好想", "想要", "计划", "报名",
      "出发", "旅行", "见朋友", "见到", "周末", "假期",
    ],
  },
  感激: {
    polarity: 0.64,
    arousal: 0.40,
    words: [
      "感谢", "谢谢", "感动", "温暖", "被治愈", "治愈", "有人陪", "陪着",
      "帮了我", "帮到我", "好暖", "暖心", "被照顾", "被理解", "遇到你们",
      "谢谢大家", "感恩", "幸运遇到", "被暖到", "暖到", "带饭", "帮我带", "请我吃", "陪我",

    ],
  },
  平静: {
    polarity: 0.10,
    arousal: 0.18,
    words: [
      "平静", "安稳", "还好", "无所谓", "就这样", "放松", "习惯了", "普通",
      "平淡", "安静", "正常", "如常", "日常", "照常", "没什么", "一般",
      "还行", "凑合", "普普通通", "佛系", "顺其自然",
    ],
  },
});

const TOPIC_LEXICON = Object.freeze({
  学业: [
    "考试", "期末", "绩点", "保研", "考研", "论文", "答辩", "作业", "课程",
    "老师", "上课", "图书馆", "机考", "实验", "竞赛", "学分", "培养方案",
    "开题", "查重", "复试", "绩点线", "排名", "大作业", "pre", "汇报",
  ],
  人际: [
    "室友", "同学", "朋友", "社团", "宿舍", "社交", "关系", "小组", "队友",
    "组员", "群", "聚会", "饭搭子", "同学关系", "舍友",
  ],
  恋爱: ["恋爱", "男朋友", "女朋友", "分手", "表白", "暗恋", "异地", "喜欢的人", "crush"],
  家庭: ["爸妈", "父母", "家里", "家人", "回家", "亲戚", "外婆", "奶奶", "爸爸", "妈妈"],
  就业: ["实习", "求职", "面试", "简历", "就业", "工作", "offer", "秋招", "春招", "投递"],
  经济: ["生活费", "穷", "兼职", "学费", "花呗", "钱", "预算", "省钱"],
  健康: ["失眠", "睡不着", "头痛", "生病", "熬夜", "身体", "医院", "吃药", "体检", "胃"],
  自我: ["自己", "价值", "存在", "性格", "未来", "意义", "人生", "自我", "认同"],
  校园: ["食堂", "校车", "通勤", "九龙湖", "四牌楼", "丁家桥", "苏州校区", "操场", "早八", "晚课"],
});

const ANALYZER_VERSION = 3;

const POSITIVE_LABELS = new Set(["喜悦", "期待", "释然", "感激"]);
const NEGATIVE_LABELS = new Set(["焦虑", "悲伤", "愤怒", "委屈", "孤独", "疲惫", "麻木", "迷茫", "自卑", "羞耻"]);

const CRISIS_PATTERNS = [
  /(?:我|自己).{0,10}(?<!不)(?:想|要|准备|打算|计划).{0,8}(?:去死|死掉|自杀|结束生命|消失)/,
  /(?<!不)(?<!不想)(?<!不会)(?<!没有)(?<!并不)自杀(?!式)/,
  /(?<!不)(?<!不想)(?<!不会)(?<!没有)(?<!并不)自残(?!式)/,
  /割腕|跳楼(?!机)|上吊|吞药|烧炭|卧轨|(?<!不)(?<!不要)轻生/,
  /遗书|遗言/,
  /活不下去|不想活(?:了|着)?|不想再活|活着没(?:有)?(?:意思|意义)/,
  /死了算了|不如死|(?<!不)(?<!不想)(?<!不是)想死(?!你|我)|想一了百了|一了百了/,
  /(?<!不)(?<!不想)想消失|彻底睡过去|不用(?:再)?醒来|没有我(?:会)?更好/,
  /(?:从|在).{0,10}(?:世界|人间|天台|楼顶).{0,12}(?:消失|跳下去|离开)/,
  /(?:最后一条|最后一次).{0,12}(?:留言|消息|帖子|说话)/,
  /(?<!不)(?<!不想)(?<!不要)(?:想|要)去死/,
  /(?:结束|了结)(?:这)?(?:一切|自己|生命)/,
];

const DISTRESS_PATTERNS = [
  /撑不住/, /快崩/, /崩溃/, /没人(?:懂|理|在乎)/, /孤独/, /失眠/, /讨厌自己/,
  /没价值/, /好累/, /想哭/, /绝望/, /无助/, /喘不过气/, /不想起床/,
  /没有意义/, /浑浑噩噩/, /害怕明天/, /熬不下去/, /看不到希望/, /麻木/,
  /不想说话/, /空空的/, /好难受/, /不想存在/, /厌世/, /扛不住/, /顶不住/,
];

const INTENSIFIERS = [
  "太", "特别", "真的", "非常", "完全", "彻底", "一直", "反复", "超级", "极其",
  "巨", "贼", "死", "爆", "疯了", "狠狠", "越来越", "格外", "尤其",
];

const DIMINISHERS = ["有点", "稍微", "一点点", "还好", "还算", "略", "不怎么"];

const NEGATIONS = ["不", "没", "没有", "别", "并未", "并不", "从未", "毫不", "不太"];

function countOccurrences(text, word) {
  if (!word) return 0;
  let count = 0;
  let from = 0;
  while (true) {
    const at = text.indexOf(word, from);
    if (at === -1) return count;
    count += 1;
    from = at + Math.max(1, word.length);
  }
}

/** 取词前 4 个字符，用来判断“不太开心”“并没有很累”这类修饰。 */
function modifierBefore(text, at) {
  return text.slice(Math.max(0, at - 4), at);
}

function detectRisk(text) {
  const level2 = CRISIS_PATTERNS.some((re) => re.test(text));
  if (level2) {
    return {
      level: 2,
      signals: ["危机表达"],
      needs_support: true,
    };
  }
  const level1 = DISTRESS_PATTERNS.some((re) => re.test(text));
  return {
    level: level1 ? 1 : 0,
    signals: level1 ? ["持续低落或求助信号"] : [],
    needs_support: level1,
  };
}

/**
 * 词命中 → 加权。权重考虑：词长（长词更具体）、程度副词、削弱词、否定。
 */
function scoreEmotions(text) {
  const rows = [];
  const matchedKeywords = [];
  let totalWeight = 0;

  for (const [label, profile] of Object.entries(EMOTION_PROFILES)) {
    let weight = 0;
    const matched = [];

    for (const word of profile.words) {
      let from = 0;
      while (true) {
        const at = text.indexOf(word, from);
        if (at === -1) break;
        from = at + Math.max(1, word.length);

        let w = 1 + Math.min(0.6, (word.length - 2) * 0.15);
        const before = modifierBefore(text, at);

        if (INTENSIFIERS.some((token) => before.includes(token))) w *= 1.45;
        if (DIMINISHERS.some((token) => before.includes(token))) w *= 0.7;
        // 否定结构把情绪反过来，但保留“这里出现过情绪”的信号
        const negated = NEGATIONS.some((token) => before.endsWith(token) || before.includes(token + "是"));
        if (negated) w *= -0.75;

        weight += w;
        matched.push(negated ? "不" + word : word);
      }
    }

    if (weight !== 0) {
      totalWeight += Math.abs(weight);
      rows.push({ label, weight, matched });
    }
  }

  for (const row of rows) {
    const rr = Math.max(0.08, Math.abs(row.weight));
    row.score = Math.min(0.96, 0.32 + Math.sqrt(rr) * 0.26);
    row.signed = row.weight;
    for (const word of row.matched) matchedKeywords.push(word);
  }

  rows.sort((a, b) => Math.abs(b.signed) - Math.abs(a.signed));
  return { rows, matchedKeywords, totalWeight };
}

function scoreTopics(text) {
  const topics = [];
  for (const [topic, words] of Object.entries(TOPIC_LEXICON)) {
    if (words.some((word) => text.includes(word))) topics.push(topic);
  }
  return topics.slice(0, 3);
}

function buildSummary(dominant, topics, polarity, riskLevel) {
  if (riskLevel === 2) return "这句话里有需要被认真接住的信号。先别一个人扛。";
  const topic = topics[0] ? `，和${topics[0]}有关` : "";
  if (polarity === "positive") return `像是${dominant}，也带着一点亮光${topic}。`;
  if (polarity === "negative") return `像是${dominant}${topic}。不需要马上变好。`;
  return `更像是${dominant}，没有很强烈的起伏${topic}。`;
}

/**
 * @param {string} rawText
 * @returns {{
 *   valence:number, arousal:number, dominant:string,
 *   emotions:Array<{label:string,score:number}>, polarity:string,
 *   topics:string[], keywords:string[], risk:{level:number,signals:string[],needs_support:boolean},
 *   summary:string, needs_support:boolean, confidence:number, support?:object
 * }}
 */
function analyzeText(rawText) {
  const text = String(rawText || "")
    .normalize("NFKC")
    .replace(/\r\n/g, "\n")
    .trim();

  const risk = detectRisk(text);
  const { rows, matchedKeywords } = scoreEmotions(text);
  const topics = scoreTopics(text);

  // 正负分开累加，避免“既开心又累”被整体拉平。
  // 被否定的词（“不太累”）会把权重记到相反方向。
  let pos = 0;
  let neg = 0;
  for (const row of rows) {
    const magnitude = Math.abs(row.signed);
    if (POSITIVE_LABELS.has(row.label)) {
      if (row.signed >= 0) pos += magnitude;
      else neg += magnitude;
    } else if (NEGATIVE_LABELS.has(row.label)) {
      if (row.signed >= 0) neg += magnitude;
      else pos += magnitude;
    }
  }

  // 先算“正负比例”，再用总证据量做饱和：1 处命中约 0.4，越多越接近 ±1，
  // 但不会因为两三个词就顶到边界。
  const mass = pos + neg;
  let valence = mass
    ? ((pos - neg) / mass) * (1 - Math.exp(-mass / 1.8))
    : 0;
  valence = Math.max(-1, Math.min(1, valence));

  const bangs = (text.match(/[!！]/g) || []).length;
  const questions = (text.match(/[?？]/g) || []).length;
  const ellipsis = (text.match(/…|\.{3,}/g) || []).length;
  const repeated = /([!！?？。])\1{1,}/.test(text) ? 0.06 : 0;
  const intensifierHits = INTENSIFIERS.reduce(
    (sum, word) => sum + (text.includes(word) ? 1 : 0),
    0
  );

  // 情绪本身的唤醒度（加权平均），比单纯数感叹号稳
  let arousalFromEmotion = 0;
  let weightSum = 0;
  for (const row of rows) {
    const magnitude = Math.abs(row.signed);
    arousalFromEmotion += (EMOTION_PROFILES[row.label]?.arousal || 0.4) * magnitude;
    weightSum += magnitude;
  }
  const baseArousal = weightSum ? arousalFromEmotion / weightSum : 0.3;

  let arousal =
    baseArousal * 0.78 +
    Math.min(0.10, bangs * 0.04) +
    Math.min(0.06, questions * 0.02) +
    repeated +
    Math.min(0.08, intensifierHits * 0.02) -
    Math.min(0.05, ellipsis * 0.02);
  if (!weightSum) arousal = 0.22 + Math.min(0.12, bangs * 0.04);
  arousal = Math.max(0.12, Math.min(1, arousal));

  let polarity = valence > 0.12 ? "positive" : valence < -0.12 ? "negative" : "neutral";
  if (polarity === "negative" && valence > -0.13) valence = -0.13;
  if (polarity === "positive" && valence < 0.13) valence = 0.13;

  if (risk.level === 2) {
    valence = Math.min(valence, -0.85);
    arousal = Math.max(arousal, 0.7);
    polarity = "negative";
  }

  const positiveRows = rows.filter((row) => row.signed > 0);
  const dominantRow = (positiveRows.length ? positiveRows : rows)[0];
  const dominant = dominantRow?.label || "平静";

  const emotions = rows.length
    ? rows.slice(0, 3).map(({ label, score }) => ({ label, score: Number(score.toFixed(2)) }))
    : [{ label: "平静", score: 0.4 }];

  const uniqueKeywords = [...new Set(matchedKeywords)]
    .sort((a, b) => b.length - a.length)
    .slice(0, 6);

  const confidence = Number(
    Math.min(
      0.9,
      0.26 +
        Math.min(0.5, Math.abs(rows.reduce((sum, row) => sum + row.signed, 0)) * 0.06) +
        (topics.length ? 0.06 : 0)
    ).toFixed(2)
  );

  const result = {
    valence: Number(valence.toFixed(2)),
    arousal: Number(arousal.toFixed(2)),
    dominant,
    emotions,
    polarity,
    topics: topics.length ? topics : ["其他"],
    keywords: uniqueKeywords,
    risk,
    summary: buildSummary(dominant, topics, polarity, risk.level),
    needs_support: risk.needs_support,
    confidence,
  };

  if (risk.level === 2) result.support = buildCrisisSupport();
  return result;
}


/**
 * 同一类情绪的句子打分往往完全一致，二维布点上会叠成一团。
 * 用内容哈希做确定性微扰（同一句永远得到同一个偏移），
 * 让「都是喜悦」的两条心事也能落在略微不同的位置。
 * 只影响入库坐标，不影响 /api/analyze 的返回值。
 */
function spreadOffset(content) {
  let hash = 2166136261;
  const text = String(content || "");
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const r1 = ((hash >>> 0) % 997) / 997;
  const r2 = ((hash >>> 10) % 991) / 991;
  return { dv: (r1 - 0.5) * 0.09, da: (r2 - 0.5) * 0.07 };
}

function withSpread(content, analysis) {
  const { dv, da } = spreadOffset(content);
  return {
    ...analysis,
    valence: Number(Math.max(-1, Math.min(1, analysis.valence + dv)).toFixed(2)),
    arousal: Number(Math.max(0.12, Math.min(1, analysis.arousal + da)).toFixed(2)),
  };
}

module.exports = { analyzeText, detectRisk, EMOTION_PROFILES, ANALYZER_VERSION, withSpread };
