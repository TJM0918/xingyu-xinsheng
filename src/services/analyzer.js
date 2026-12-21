"use strict";

const { buildCrisisSupport } = require("./support");

/**
 * 一个刻意保持“保守”的中文规则分析器：
 * - 只做情绪/主题粗分，不做心理诊断；
 * - 危机识别优先于情绪识别；
 * - 即使模型不可用，/api/analyze 也永远有结果。
 *
 * 第四版做了三件事：
 * 1. 词表按校园真实表达大幅扩写，长词优先（避免“一个人”与“一个人吃饭”重复计数）；
 * 2. 增加语境掩码（“积累”“困难”里的“累/困”不算疲惫）与双重否定识别；
 * 3. 主导情绪直接取证据最强的正向条目，保证 dominant 与 emotions[0] 不打架。
 *
 * 约定：一个词只属于一类情绪。跨类重复会让同一处证据被记两遍，
 * 所以新增词时先搜一下它是否已经在别的类里。
 */

const EMOTION_PROFILES = Object.freeze({
  焦虑: {
    polarity: -0.62,
    arousal: 0.72,
    words: [
      "焦虑", "紧张", "担心", "担忧", "压力", "害怕", "不安", "心慌", "慌张",
      "发慌", "慌乱", "发抖", "手抖", "忐忑", "坐立不安", "提心吊胆", "七上八下",
      "心里没底", "没底", "不敢想", "不敢查", "不敢看", "考砸", "挂科", "挂了一门",
      "补考", "重修", "怕挂", "怕考", "怕错", "怕输", "来不及", "赶due", "赶作业",
      "赶不上", "做不完", "背不完", "刷不完", "赶不完", "交不上", "崩了", "要炸了",
      "顶不住", "悬了", "没考好", "考不好", "没发挥", "考崩", "考不过", "内耗",
      "内卷", "卷不过", "期末周", "绩点线", "被催", "催进度", "催稿", "催交",
      "ddl", "DDL", "deadline", "通宵", "熬夜赶", "急死", "急得", "着急",
      "心急", "发愁", "犯愁", "愁人", "慌得", "心慌慌", "没戏了", "凉了",
      "完蛋", "要命", "慌",
    ],
  },
  悲伤: {
    polarity: -0.80,
    arousal: 0.44,
    words: [
      "难过", "伤心", "失落", "想哭", "哭了", "哭了一场", "哭到", "眼泪", "泪目",
      "鼻酸", "鼻子酸", "心酸", "酸涩", "苦涩", "心痛", "心碎", "遗憾", "后悔",
      "难受", "难受死", "堵得慌", "胸口闷", "低沉", "低落", "沮丧", "灰心",
      "心情好差", "心情很差", "心情不好", "心情糟", "心情糟糕", "心情低落",
      "失望", "失去", "破防", "抑郁", "崩溃", "绝望", "没希望", "丧气", "好丧",
      "emo", "分手", "想家", "想爸妈", "想念", "舍不得", "离别", "散伙", "空落落",
      "心里空", "空落", "心累", "无力", "无力感", "内疚", "愧疚", "自责", "后悔死",
      "都怪我", "怪我", "我的错", "全错", "对不起", "抱歉", "辜负", "被辜负",
      "悲伤", "伤感", "低落感", "心里堵", "喘不上气", "闷得慌", "眼里没光",
      "提不起精神", "心口疼", "委屈巴巴", "面试挂了", "笔试挂了",
    ],
  },
  愤怒: {
    polarity: -0.70,
    arousal: 0.88,
    words: [
      "生气", "愤怒", "愤慨", "恼火", "火大", "火气", "暴怒", "气死", "气疯",
      "气到", "气不过", "想骂人", "骂人", "讨厌", "恶心", "恶心人", "膈应",
      "下头", "无语", "无语子", "什么鬼", "搞什么", "服了", "真行", "呵呵",
      "离谱", "离谱到家", "过分", "欺人太甚", "得寸进尺", "双标", "不讲理",
      "不讲武德", "凭什么", "凭什么啊", "不公平", "憋屈", "受不了", "忍不了",
      "受不了了", "烦躁", "闹心", "心烦", "好烦", "烦死", "烦人", "烦透",
      "又来了", "被迫", "摆脸色", "甩锅", "白嫖", "白干", "吵架", "争吵",
      "阴阳怪气", "被阴阳", "嘲讽", "不公", "气人", "气炸", "火冒三丈", "怒",
      "恼", "怨恨", "记恨", "冲突", "对着干", "无语住", "招人烦", "讨人厌",
    ],
  },
  委屈: {
    polarity: -0.66,
    arousal: 0.56,
    words: [
      "委屈", "不甘心", "不甘", "被冤枉", "冤枉", "背锅", "凭什么是我",
      "为什么是我", "凭什么总是我", "没人理解", "被误解", "误解", "解释不清",
      "说不清", "白费", "白付出", "付出没有回报", "吃力不讨好", "好心没好报",
      "热脸贴冷屁股", "只有我", "全是我", "明明是我", "明明", "功劳被抢",
      "抢功", "被抢功", "被忽视", "被无视", "被冷落", "被排挤", "被针对",
      "被区别对待", "不被看见", "没人看见", "没人看见我", "忍气吞声", "咽下去",
      "打碎牙往肚子里咽", "不被理解", "不被认可", "不被重视", "被当空气",
      "替人背锅", "做了白做", "白忙一场", "不被珍惜", "我一个人做",
      "都是我做", "全是我做", "没人帮忙", "没人搭把手",
    ],
  },
  孤独: {
    polarity: -0.72,
    arousal: 0.34,
    words: [
      "孤独", "孤单", "寂寞", "一个人", "一个人吃饭", "一个人自习", "一个人走",
      "一个人过", "独来独往", "形单影只", "孤零零", "孤身", "没人陪", "没人一起",
      "没人聊天", "没人说话", "没朋友", "没有朋友", "找不到人", "融不进去",
      "融不进", "格格不入", "合不来", "插不上话", "没话说", "社恐", "i人",
      "边缘人", "透明人", "局外人", "被孤立", "被排除", "被落下", "落单",
      "无人可说", "没有可以说话的人", "宿舍只有我", "空荡荡", "没人懂",
      "没人理", "无人问津", "独处久了", "社交无能", "不会社交", "交不到朋友",
      "一个人扛", "自己扛", "没人分担", "冷战",
    ],
  },
  疲惫: {
    polarity: -0.52,
    arousal: 0.24,
    words: [
      "累", "好累", "很累", "特别累", "累死", "累瘫", "累趴", "累垮", "疲惫",
      "疲倦", "乏力", "没力气", "没精神", "提不起劲", "提不起力气", "精疲力尽",
      "身心俱疲", "筋疲力尽", "好困", "很困", "特别困", "困死", "困倦", "犯困",
      "困得", "打瞌睡", "睁不开眼", "熊猫眼", "黑眼圈", "睡眠不足", "睡不够",
      "睡不着", "失眠", "熬夜", "熬大夜", "熬到", "硬熬", "硬撑", "撑不住",
      "扛不住", "扛着", "透支", "连轴转", "满课", "早八", "晚课", "赶车",
      "通勤", "搬砖", "加班", "开会", "一晚上", "折腾", "消耗", "麻了", "瘫",
      "瘫着", "躺着", "起不来", "不想动", "不想上课", "不想上班", "上不下去",
      "学不下去", "忙不完", "忙到", "疲于奔命", "心力交瘁", "没睡好", "睡不好",
      "熬不动", "顶不住了", "累到", "歇不下来",
    ],
  },
  麻木: {
    polarity: -0.44,
    arousal: 0.14,
    words: [
      "麻木", "麻木了", "无感", "没感觉", "没感觉了", "没情绪", "没什么感觉",
      "毫无波澜", "没有波澜", "心如死灰", "空心", "空壳", "面无表情",
      "浑浑噩噩", "行尸走肉", "机械", "机械重复", "日复一日", "重复", "照旧",
      "摆烂", "摆烂了", "躺平", "躺了", "混日子", "混着", "得过且过", "应付",
      "敷衍", "提不起兴趣", "什么都提不起兴趣", "什么都不想做", "什么都不想干",
      "不想说话", "不想说", "懒得说", "算了", "就这样吧", "随便", "随便吧",
      "都行", "爱咋咋地", "无所谓", "无所谓了", "没劲", "没意思", "无聊",
      "索然无味", "刷手机", "麻木不仁", "爱谁谁", "破罐子破摔", "没盼头",
      "不想解释", "懒得解释", "懒得争", "不想争",
    ],
  },
  迷茫: {
    polarity: -0.40,
    arousal: 0.40,
    words: [
      "迷茫", "困惑", "疑惑", "没方向", "找不到方向", "没有方向", "没有目标",
      "不知道", "不知道自己适合", "不知道干什么", "不知道自己想干嘛", "怎么办",
      "无措", "不知所措", "手足无措", "看不清", "看不到未来", "走一步看一步",
      "选什么", "怎么选", "选哪个", "该选", "要不要", "该不该", "纠结", "犹豫",
      "拿不定主意", "十字路口", "岔路", "前途", "出路", "何去何从", "想不明白",
      "想不通", "不确定", "如果当初", "万一选错", "试错", "走弯路", "人生方向",
      "规划", "没有规划", "迷茫感", "该往哪走", "往哪走", "没有答案",
      "不知道选", "不知道该怎么", "心里没数", "六神无主",
    ],
  },
  自卑: {
    polarity: -0.74,
    arousal: 0.46,
    words: [
      "自卑", "自卑感", "废物", "废物一个", "我不行", "我做不到", "我好差",
      "我太差", "我真差", "不够好", "不够优秀", "差劲", "很差", "太差",
      "很差劲", "配不上", "不配", "不配拥有", "不值得", "不值得被喜欢",
      "不如别人", "比不上", "比不上别人", "比不过", "别人都比我", "谁都比我有",
      "低人一等", "拖后腿", "拉胯", "没用", "一无是处", "自我否定", "否定自己",
      "自我怀疑", "自我厌恶", "讨厌自己", "恨自己", "看不起自己", "自己很差",
      "我是垃圾", "失败", "失败者", "好笨", "我太笨", "太蠢", "fw", "FW",
      "我不值得", "能力不行", "什么都不如人", "很差劲的", "我好没用", "好差",
    ],
  },
  羞耻: {
    polarity: -0.68,
    arousal: 0.62,
    words: [
      "羞耻", "羞愧", "丢脸", "丢人", "丢死人了", "丢人现眼", "尴尬",
      "尴尬死", "尬死", "社死", "社死现场", "社会性死亡", "难为情", "脸红",
      "当众", "被当场", "出丑", "当众出丑", "翻车", "没脸见人",
      "恨不得钻地缝", "抬不起头", "无地自容", "公开处刑", "羞死", "羞于",
      "难以启齿", "说不出口", "没脸", "出洋相", "当众翻车",
    ],
  },
  喜悦: {
    polarity: 0.84,
    arousal: 0.64,
    words: [
      "开心", "好开心", "超开心", "巨开心", "太开心", "贼开心", "开心死",
      "高兴", "高兴死", "快乐", "快乐死", "幸福", "幸福死", "太好了", "好耶",
      "好棒", "棒极了", "太棒了", "牛逼", "激动", "兴奋", "满足", "值得",
      "成功", "顺利", "惊喜", "幸运", "笑死", "笑死我", "笑疯", "笑出声",
      "哈哈哈", "美滋滋", "开森", "心花怒放", "眉开眼笑", "圆梦", "梦想成真",
      "如愿", "得偿所愿", "上岸", "上岸了", "保研成功", "录取", "被录取",
      "拿到名额", "拿到奖", "获奖", "拿奖", "冠军",
      "满分", "过线", "过了线", "搞定", "拿下", "稳了", "赢了", "中奖",
      "发工资", "发钱", "放假", "放假啦", "被夸", "被表扬", "被认可", "好评",
      "点赞", "开心到", "舒服", "惬意", "激动死", "惊喜到", "得偿所愿的",
      "心情不错", "心情很好", "心情好", "不错",
    ],
  },
  释然: {
    polarity: 0.56,
    arousal: 0.28,
    words: [
      "释然", "释怀", "放下", "放下了", "看开了", "看淡了", "想开了", "想通了",
      "算了算了", "没关系", "不纠结了", "接受了", "和解", "翻篇", "过去了",
      "过去就过去", "轻松", "松口气", "松了口气", "松了一口气", "长舒一口气",
      "如释重负", "终于", "总算", "总算熬", "熬过去", "熬过来了", "缓过来",
      "好起来了", "没那么糟", "还行吧", "心结解开", "坦然", "豁然", "告一段落",
      "结束了也好", "尽力了", "随它去", "看开", "及格", "放下了心", "宽心",
      "想开", "不较劲了", "不拧巴了", "翻过去了",
    ],
  },
  期待: {
    polarity: 0.52,
    arousal: 0.54,
    words: [
      "期待", "盼望", "盼着", "憧憬", "希望", "等着", "等不及", "迫不及待",
      "搓手手", "坐等", "盼着放假", "想去", "约好", "约好了", "准备去",
      "快到了", "好想", "报名", "出发", "旅行", "见朋友", "见到", "周末",
      "假期", "期待已久", "满怀期待", "未来可期", "来日可期", "下一站",
      "等着见面", "等着看", "开始期待", "有心气", "有盼头", "等这一天",
      "终于要", "马上就要",
    ],
  },
  感激: {
    polarity: 0.64,
    arousal: 0.40,
    words: [
      "感谢", "谢谢", "多谢", "感恩", "感激", "感动", "温暖", "暖心", "好暖",
      "被暖到", "暖到", "心里一暖", "被治愈", "治愈", "有人陪", "陪着", "陪我",
      "陪我聊", "陪我吃饭", "陪我走", "帮了我", "帮到我", "帮大忙",
      "帮了我大忙", "帮我带", "带饭", "给我带饭", "给我占座", "借我笔记",
      "帮我改", "帮我讲", "教我", "开导我", "被照顾", "被理解", "被关心",
      "被惦记", "被记得", "被包容", "被接住", "有人听", "有人愿意听",
      "遇到你们", "谢谢大家", "谢谢老师", "谢谢室友", "谢谢同学", "幸运遇到",
      "麻烦你了", "托你的福", "辛苦了", "帮上忙", "心里很暖", "真的很谢谢",
    ],
  },
  平静: {
    polarity: 0.10,
    arousal: 0.18,
    words: [
      "平静", "平和", "安稳", "安心", "放松", "安静", "安安静静", "平淡",
      "平平淡淡", "普普通通", "普通", "一般", "还行", "还好", "没什么",
      "没什么特别", "日常", "如常", "照常", "正常", "习惯了", "就这样",
      "平淡无奇", "波澜不惊", "心如止水", "平常心", "老样子", "一如往常",
      "安好", "没事", "没事了", "还可以", "凑合", "佛系", "顺其自然",
      "简简单单", "平平安安", "岁月静好", "安安稳稳", "无风无浪",
    ],
  },
});

const TOPIC_LEXICON = Object.freeze({
  学业: [
    "考试", "期末", "绩点", "保研", "考研", "论文", "答辩", "作业", "课程",
    "老师", "上课", "图书馆", "机考", "实验", "竞赛", "学分", "培养方案",
    "开题", "查重", "复试", "绩点线", "排名", "大作业", "pre", "汇报",
    "选课", "退课", "补考", "重修", "课程设计", "毕设", "盲审", "中期",
    "组会", "出分", "查分", "成绩", "分数", "平时分", "课堂展示", "小组展示",
    "实验室", "答辩前", "国奖", "奖学金", "助学金",
  ],
  人际: [
    "室友", "舍友", "同学", "朋友", "社团", "宿舍", "班级", "社交", "关系",
    "小组", "队友", "组员", "群", "聚会", "饭搭子", "搭子", "矛盾", "闹翻",
    "冷战", "孤立", "排挤", "被排挤", "舍友", "室友关系", "同学关系",
    "朋友圈", "社交软件", "同学群", "班群", "社团活动", "部门", "学长",
    "学姐", "学弟", "学妹", "导师", "导员", "辅导员",
  ],
  恋爱: [
    "恋爱", "男朋友", "女朋友", "分手", "表白", "暗恋", "异地", "喜欢的人",
    "crush", "复合", "前任", "对象", "暧昧", "约会", "心动", "情书",
    "在一起", "见家长", "异地恋", "分手了", "被分手", "单相思",
  ],
  家庭: [
    "爸妈", "父母", "家里", "家人", "回家", "亲戚", "外婆", "奶奶", "爷爷",
    "姥姥", "姥爷", "父亲", "母亲", "独生", "打电话", "视频", "年夜饭",
    "老家", "户口", "家庭", "催婚", "催考", "报喜不报忧",
  ],
  就业: [
    "实习", "求职", "面试", "简历", "就业", "工作", "offer", "秋招", "春招",
    "投递", "笔试", "群面", "单面", "意向书", "三方", "派遣", "考公",
    "省考", "国考", "选调", "事业单位", "面试官", "招聘", "宣讲会",
    "内推", "转正", "试用期", "加班费", "薪资", "入职", "离职",
  ],
  经济: [
    "生活费", "穷", "兼职", "学费", "花呗", "信用卡", "预算", "省钱",
    "借钱", "报销", "房租", "押金", "攒钱", "月光", "打工", "家教",
    "工资", "补贴", "花销", "开销", "还钱", "欠钱",
  ],
  健康: [
    "失眠", "睡不着", "头痛", "头晕", "生病", "发烧", "感冒", "熬夜",
    "身体", "医院", "吃药", "体检", "胃", "心脏", "咳嗽", "过敏",
    "牙疼", "生理期", "例假", "低血糖", "贫血", "脱发", "长痘", "体重",
    "焦虑症", "抑郁", "心理", "情绪", "睡眠", "作息", "运动", "跑步",
  ],
  自我: [
    "自己", "价值", "存在", "性格", "未来", "意义", "人生", "自我", "认同",
    "成长", "边界", "内耗", "自信", "底气", "选择", "方向", "目标",
    "梦想", "期待的自己", "接受自己", "喜欢自己", "讨厌自己",
  ],
  校园: [
    "食堂", "校车", "通勤", "九龙湖", "四牌楼", "丁家桥", "苏州校区",
    "操场", "早八", "晚课", "图书馆", "教学楼", "宿舍", "快递", "排队",
    "抢课", "选课系统", "校园网", "断电", "查寝", "门禁", "澡堂",
    "开水房", "打印店", "超市", "校医院", "体育馆", "游泳馆", "跑道",
  ],
});

const ANALYZER_VERSION = 4;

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
  /睡不着/, /不想动/, /提不起劲/, /没力气/, /活着好累/, /撑不下去/,
];

const INTENSIFIERS = [
  "太", "特别", "真的", "非常", "完全", "彻底", "一直", "反复", "超级", "极其",
  "巨", "贼", "爆", "疯了", "狠狠", "越来越", "格外", "尤其", "简直", "无比",
];

const DIMINISHERS = ["有点", "稍微", "一点点", "还好", "还算", "略", "不怎么", "有些"];

// 长词优先，避免「不太」被拆成「不」+「太」这类误判。
const NEGATIONS = [
  "并没有", "从来没有", "从来没", "从来不", "不怎么", "没有", "并不", "从未",
  "毫不", "不太", "不是", "别", "没", "不",
];

/**
 * 语境掩码：这些词里的「累 / 困」不是情绪。
 * 例如「积累经验」「困难」不应被计入疲惫。
 */
const MASK_WORDS = [
  "积累", "累积", "累加", "累计", "困难", "困难户", "困难重重", "不错过",
];

const WORD_ENTRIES = [];
for (const [label, profile] of Object.entries(EMOTION_PROFILES)) {
  for (const word of profile.words) {
    WORD_ENTRIES.push({ word, label, length: word.length });
  }
}

/** 长词先匹配；同一段文字只接受一次，避免重叠词重复计分。 */
function findMatches(text) {
  const occupied = new Uint8Array(text.length);
  const candidates = [];

  for (const mask of MASK_WORDS) {
    let from = 0;
    while (true) {
      const at = text.indexOf(mask, from);
      if (at === -1) break;
      for (let i = at; i < at + mask.length; i += 1) occupied[i] = 1;
      from = at + mask.length;
    }
  }

  for (const entry of WORD_ENTRIES) {
    let from = 0;
    while (true) {
      const at = text.indexOf(entry.word, from);
      if (at === -1) break;
      candidates.push({
        word: entry.word,
        label: entry.label,
        at,
        length: entry.length,
      });
      from = at + Math.max(1, entry.length);
    }
  }

  candidates.sort((a, b) => b.length - a.length || a.at - b.at);

  const accepted = [];
  for (const candidate of candidates) {
    let free = true;
    for (let i = candidate.at; i < candidate.at + candidate.length; i += 1) {
      if (occupied[i]) {
        free = false;
        break;
      }
    }
    if (!free) continue;
    for (let i = candidate.at; i < candidate.at + candidate.length; i += 1) occupied[i] = 1;
    accepted.push(candidate);
  }

  accepted.sort((a, b) => a.at - b.at);
  return accepted;
}

/** 取词前 5 个字符，用来判断「不太开心」「真的有点累」这类修饰。 */
function modifierBefore(text, at) {
  return text.slice(Math.max(0, at - 5), at);
}

function parseModifiers(before) {
  let rest = before;
  let negations = 0;
  // 双重否定（「没有不开心」）要翻回来；最多剥两层，够用且不失控。
  for (let depth = 0; depth < 2; depth += 1) {
    const neg = findNegationSuffix(rest);
    if (!neg) break;
    rest = rest.slice(0, -neg.length);
    negations += 1;
  }
  return { rest, negated: negations % 2 === 1, negations };
}

/**
 * 「特别开心」里的「别」不是否定，「区别」「告别」也不是。
 * 只有单独成词的「别」才翻转方向。
 */
const BIELIKE_PREFIX = "特区告个分识性级类离差派鉴辨";

function findNegationSuffix(rest) {
  for (const token of NEGATIONS) {
    if (!rest.endsWith(token)) continue;
    if (token === "别") {
      const beforeChar = rest[rest.length - 2];
      if (beforeChar && BIELIKE_PREFIX.includes(beforeChar)) continue;
    }
    return token;
  }
  return null;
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

/** 词命中 → 加权。权重考虑：词长（长词更具体）、程度副词、削弱词、否定。 */
function scoreEmotions(text) {
  const matches = findMatches(text);
  const rows = [];
  const matchedKeywords = [];

  for (const match of matches) {
    let weight = 1 + Math.min(0.6, (match.length - 2) * 0.15);
    const { rest, negated, negations } = parseModifiers(modifierBefore(text, match.at));

    if (INTENSIFIERS.some((token) => rest.includes(token))) weight *= 1.45;
    if (DIMINISHERS.some((token) => rest.includes(token))) weight *= 0.7;
    if (negated) weight *= -0.75;
    // 双重否定（“没有不开心”）证据本身是模糊的，压一压，别让一句话翻转结论。
    else if (negations >= 2) weight *= 0.6;

    let row = rows.find((item) => item.label === match.label);
    if (!row) {
      row = { label: match.label, weight: 0, matched: [] };
      rows.push(row);
    }
    row.weight += weight;
    row.matched.push(negated ? "不" + match.word : match.word);
    matchedKeywords.push(negated ? "不" + match.word : match.word);
  }

  for (const row of rows) {
    row.signed = row.weight;
    row.score = Math.min(0.96, 0.32 + Math.sqrt(Math.max(0.08, Math.abs(row.weight))) * 0.26);
  }

  rows.sort((a, b) => Math.abs(b.signed) - Math.abs(a.signed));
  return { rows, matchedKeywords };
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
  if (dominant === "平静") return `更像是平静，没有很强烈的起伏${topic}。`;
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
 *   summary:string, needs_support:boolean, confidence:number, provider?:string, support?:object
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

  // 只有“正向证据”参与主导情绪：被否定的词（“不开心”）不能当成本句的标签。
  // dominant 直接取 emotions[0]，保证详情面板里两个字段永远一致。
  const positiveRows = rows.filter((row) => row.signed > 0);
  const emotions = positiveRows.length
    ? positiveRows.slice(0, 3).map(({ label, score }) => ({ label, score: Number(score.toFixed(2)) }))
    : [{ label: "平静", score: 0.4 }];
  let dominant = emotions[0].label;

  // 宁可多看见一点难受，也不要把混合情绪说成一片喜庆：
  // 当最强的正面证据旁边紧挨着一个负面情绪（≥80%），以负面那个为主导。
  const topRow = rows.find((row) => row.signed > 0);
  if (topRow && POSITIVE_LABELS.has(topRow.label)) {
    const rival = rows.find(
      (row) =>
        row.signed > 0 &&
        NEGATIVE_LABELS.has(row.label) &&
        Math.abs(row.signed) >= Math.abs(topRow.signed) * 0.8
    );
    if (rival) {
      dominant = rival.label;
      const idx = emotions.findIndex((item) => item.label === rival.label);
      if (idx > 0) {
        const [picked] = emotions.splice(idx, 1);
        emotions.unshift(picked);
      }
    }
  }

  // 危机优先：一句“我不想活了，但今天实验做完了有点开心”不能把主导情绪标成喜悦。
  if (risk.level === 2 && !NEGATIVE_LABELS.has(dominant)) {
    dominant = "悲伤";
    emotions.unshift({ label: "悲伤", score: 0.9 });
    emotions.splice(3);
  }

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

module.exports = {
  analyzeText,
  detectRisk,
  EMOTION_PROFILES,
  ANALYZER_VERSION,
  withSpread,
  // 仅供测试观察中间结果，不参与对外接口。
  scoreEmotions,
};
