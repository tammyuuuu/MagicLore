# 阶段 3B 关系分析的计算范围与复核

八字与印占默认打开通用项目，场景可设为朋友、家人、同事、合作伙伴或婚恋。解释中的讨论主题是对照盘面的阅读提示。夫妻星和印度八项婚配需要指定传统角色。选择以人物为准，交换 A/B 时保持同一人物的角色，保存关系档案时一并保存场景与角色。已保存的旧记录缺省使用通用场景。

## 八字

双方分别调用单人 `calculateBaziWithPatterns`。关系视图固定采用出生地 IANA 民用时间、零点换日、立春换年及节令定月，出生年份范围 1901–2100。个人计算核心需要出生时间、可解析的出生地时区和起运用的性别。档案性别用于传统大运顺逆，不决定婚配角色。

- **四柱及十神**。列出双方干支、藏干、十神与纳音。A 看 B 时，每个十神以 A 日干为参照，取 B 对应的明干或藏干；反向重新计算。
- **干支互动**。逐一核对 16 对跨盘柱的天干生克、五合及地支六合、冲、害、破、刑。三刑的两支子集单列。跨盘三合、三会及三刑齐见时给出三个实际柱位，不将两张命盘合并为个人旺衰或化局判断。[《三命通会》卷二](https://zh.wikisource.org/zh-hans/三命通會/卷二)
- **五行与婚恋**。四干与四支本五行做明字计数。旺衰及喜忌取单人综合引擎，以月令、日主、对方对应柱位呈现，个人引擎判为待定时保留原因。传统配偶宫取日支，财星及官杀分别按用户指定角色查本盘明干、藏干。[《子平真诠》原文](https://upload.wikimedia.org/wikipedia/commons/f/fe/NLC416-11jh010455-35296_%E5%AD%90%E5%B9%B3%E7%9C%9F%E8%A9%AE.pdf)
- **大运流年**。立春年度用六十干支纪年，双方均查原核心的八步大运年表，分别列出大运／流年与对方日柱的互动及双方同期大运关系。年表起止按整年展示，交运年内的日时切分、流月和关系总分未参与计算。

## 印度占星

复用单人 Lahiri 岁差、地心恒星黄道、近似真交点与整宫制。D9 黄经为 D1 恒星黄经乘九后取模 360°，上升与行星分别计算。月宿等分 27 宿，每宿四足。D1 与 D9 均复用原北印度式绘图器。两人的同座及跨盘照射按星座顺数；七曜第七照，火星另取四／八、木星五／九、土星三／十，交点不发出照射。第七宫及宫主分别在 D1、D9 独立查找，还列出另一人同分盘落入该宫星座的星体。

**Ashtakoota** 采用 Saravali 公开八项表的 36 分原始分版本。月宿指恒星月亮所在宿，方向表以新娘为行、新郎为列。分值依次为 Varna 1、Vashya 2、Tara 3、Yoni 4、Graha Maitri 5、Gana 6、Bhakoot 7、Nadi 8。Varna 使用该文档的水／火／风／土序列，为月座传统分组。Maitri 用天然友敌关系，友敌得 2、中敌得 1。Tara 双向含起宿计数。原表 Vashya 的分类说明略去射手座，此处按射手前半人形、后半四足补齐；摩羯前半四足、后半水生。恰好 15° 属后半。无额外减免、抵消或合格线。[Saravali 八项表及各分表](https://saravali.github.io/astrology/astakoota.html) · [天然友敌表](https://saravali.github.io/astrology/dignities.html) · [Vashya 半座分类](https://www.drikpanchang.com/tutorials/jyotisha/kundali-match/ashta-kuta/vashya-kuta.html?lang=en)

**Manglik** 采用上升、月亮、金星三个起点，分别显示火星落入 1、2、4、7、8、12 宫的原始命中。不同派别的抵消、轻重及综合定级未上线。**关系周期**取双方个人 Vimshottari 大运，以所选 UTC 日期零时查左闭右开的区间，列出双方大运的实际交集。范围从个人出生至已有九段年表末端，未外推子运或婚期。[Drik Panchang 火星婚配规则](https://www.drikpanchang.com/jyotisha/mangal-dosha/mangal-dosha-calculator.html)

## 独立验证

复现程序需要 64 位 Windows Python、网络读取公开计分表，以及[阶段 2 说明](western/STAGE2_REFERENCE.md)所列固定 SHA-256 的 Swiss Ephemeris DLL。运行常规回归时只读取已提交的[参考夹具](vedic/pair-reference.json)。

```text
python tools/reference_pair_3b.py path/to/swedll64.dll
node --test tests/bazi/pairAnalysis.test.js tests/vedic/pairAnalysis.test.js tests/mobile/pair-workspace.test.js
```

| 项目 | 参考与实测 |
|---|---|
| 四柱与大运 | 3 例与 lunar-javascript 单独排盘对照，12 柱、24 个大运干支及顺逆一致。涵盖两种起运方向。 |
| 十神与干支 | 100 种有向干组合与 lunar-javascript 十神表一致。144 种有向支组合与单独列出的规则表逐项核验。 |
| 八项计分 | Python 解析发布方 Yoni、Vashya、Gana 的 HTML 表，从独立分类表计算参考摘要。108 个宿足中点加 4 个半座边界探针，112 × 112 个有方向组合的八项分值全部一致。 |
| D1 / D9 | 北京、格林尼治两个时地独立 Swiss/Moshier Lahiri 对算。D1 七曜最大黄经差 0.004436°，上升 0.001371°，近似真交点 0.100150°。D9 七曜最大黄经差 0.039919°。样本行星整宫落宫、月宿和 D9 星座一致。 |
| 大运与婚配位置 | 用参考月亮独立换算首段大运终点，两例最大差 1.883 日。另校验大运端点切换、出生前范围、双向照射规则和火星三个起点。靠近换运日或宿足边界时，星历差异可能改变结果。 |

桌面 Node 双人计算基准各取 40 次，不包括 UI、文件加载、Worker 启动及网络。八字中位 75.48 ms、P95 95.97 ms，印占中位 0.36 ms、P95 0.75 ms，八项查表 P95 0.042 ms。HTTP/PWA 的八字计算在 Worker 中调用已有八字包，直接打开本地文件时共用同一计算函数。两种体系只在访问时加载，根据出生输入缓存个人结果，切换场景、排序和换角色复用已有结果。离线重开需要先在联网时访问对应资源。
