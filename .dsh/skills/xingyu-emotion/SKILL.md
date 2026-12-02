---
name: xingyu-emotion
description: >
  星语心声（IF.Link）的情绪分析规范：把一句中文心事标注成 valence / arousal / 主导情绪 /
  风险等级，或审查现有的 analyzer.js 与词表是否把某句话判歪了。当任务涉及「情绪标注」「情绪判错」
  「全是中性」「安抚文案」「危机识别」「星海星星聚成一团」，或要新增/调整情绪词表时使用。
  不用于心理诊断，也不产出给用户看的诊断结论。
---

# 星语心声情绪分析

一句话对应一组坐标：`valence`（愉快度 −1…1）、`arousal`（唤醒度 0…1）、
`dominant`（15 类之一）、`risk.level`（0 / 1 / 2）。星海按前两个值布点，
所以判歪的不只是文案，整片天空的形状也会跟着错。

## 判定顺序（不可调换）

1. **先判危机**：命中 `CRISIS_PATTERNS` → `level 2`，`valence ≤ −0.85`、`arousal ≥ 0.7`，
   强制 `polarity = negative`，并返回 `support`（转介资源）。此时其它情绪标签只是补充。
2. **再判求助信号**：命中 `DISTRESS_PATTERNS` → `level 1`，`needs_support = true`，不改变极性。
3. **再算情绪**：按词表加权，得到 `dominant` 与 `emotions`（最多 3 个）。
4. **最后判主题**：学业 / 人际 / 恋爱 / 家庭 / 就业 / 经济 / 健康 / 自我 / 校园，最多 3 个。

危机优先于一切：一句「我不想活了，但今天实验做完了」是 level 2，不是喜悦。

## 情绪标签（15 类）

负面 10 类：焦虑、悲伤、愤怒、委屈、孤独、疲惫、麻木、迷茫、自卑、羞耻。
正面 4 类：喜悦、释然、期待、感激。
中性 1 类：平静。

每类的极性基准、唤醒度基准和词表见 [references/emotion-lexicon.md](references/emotion-lexicon.md)。
新增词条时把词放进最贴近的那一类，不要为了「看起来更负面」跨类堆词。

## 打分的三条约束

- **valence 要饱和而不是线性**：用 `比例 × (1 − e^(−证据量/1.8))`。一处命中约 ±0.4，
  越多越接近 ±1，但两三个词不该直接顶到边界。改动公式后必须跑
  `node --test tests/analyzer.test.js`，其中有一条专门守住这个边界。
- **否定翻转方向**：词前 4 个字符出现「不 / 没 / 没有 / 别 / 并不 / 从未」时权重取负
  （例如「不太累」应计入正面，而不是负面）。
- **程度词调节幅度**：「太 / 真的 / 超级 / 一直」×1.45，「有点 / 稍微 / 还算」×0.7。

## 常见判错的修法

| 现象 | 多半原因 | 修法 |
|---|---|---|
| 大量句子落在「平静」 | 词表没覆盖这类表达 | 先补词条，再考虑调阈值；不要靠调阈值硬掰 |
| 负面句被判成正面 | 否定逻辑或正负集合写反 | 检查 `POSITIVE_LABELS` / `NEGATIVE_LABELS` 的分支 |
| 一句里有两种情绪只出一个 | 只取 `rows[0]` | `emotions` 保留前 3 个，报告里说明混合情绪 |
| 星海聚成三个点 | 前端用三档 valence 布点 | 检查 `analysis.valence/arousal` 是否随条目落库 |
| 「想死你了」被判危机 | 危机正则缺少搭配排除 | 补 `(?!你|我)` 之类的否定前瞻，而不是删规则 |

## 标注时的输出契约

调用 `POST /api/analyze`（body: `{ text }`），返回 `data`：

```json
{
  "valence": -0.72, "arousal": 0.56, "dominant": "焦虑",
  "emotions": [{"label": "焦虑", "score": 0.86}],
  "polarity": "negative", "topics": ["学业"], "keywords": ["保研", "睡不着"],
  "risk": {"level": 0, "signals": [], "needs_support": false},
  "summary": "像是焦虑，和学业有关。不需要马上变好。",
  "needs_support": false, "confidence": 0.62
}
```

`confidence` 低于 0.4 时不要假装确定：在报告里直接写「证据不足」，不要为了让结果好看而猜一个标签。

## 写安抚文案前

先读 [references/crisis-rules.md](references/crisis-rules.md)。硬性红线：不做诊断、不评价值得与否、
不承诺保密、不给「多喝热水」式建议、不出现第一人称示好（「我懂你」「我陪着你」）。

## 验证

```bash
node --test tests/analyzer.test.js        # 规则与边界
node -e "console.log(require('./src/services/analyzer').analyzeText('…'))"   # 单句抽查
```

改完词表至少抽 10 句真实心事（含 1 句危机、1 句混合情绪、1 句纯日常），对比改动前后的
`dominant` 与 `valence`，把变化写进提交信息。
