import json
from pathlib import Path

root = Path(r"D:\桌面文件\作品集\PAT-Advanced-Coach")
algo = json.loads((root / "data/processed/pat_algo_analysis.json").read_text(encoding="utf-8"))
eng = json.loads((root / "data/processed/pat_english_analysis.json").read_text(encoding="utf-8"))

lines = [
    "# PAT 甲级 2026 冬季考试 · Python 3 冲刺全攻略与 179 真题语料总报告",
    "",
    "- **考试时间**：2026 年 12 月 26 日（周六）13:30–16:30（共 180 分钟，4 道全英文编程题：20 + 25 + 25 + 30 = 100 分）",
    "- **报名截止**：2026 年 12 月 19 日 23:59（官网 https://www.patest.cn ，线上考需提前完成 OMS 客户端 v2.1.3 双机位自测）",
    "- **有影响力的成绩门槛**：**85+ 分**（阿里/华为等名企优录、百度免笔试线）｜**90~95+ 分 / Top 30**（微软亚洲研究院、浙大计算机复试高含金量黄金线）｜**100 满分 / Top 10-15**（腾讯/Google 直通面试王牌线）",
    "- **本地全栈辅助 App 地址**：http://127.0.0.1:5488 （日常双击 `启动PAT冲刺助手.bat` 即可打开）",
    "",
    "## 一、179 道甲级真题（1001–1179）算法与数据结构定量分析",
    "",
    f"> {algo['overview']['examStructureLaw']}",
    "",
    "| 算法与数据结构模块 | 主考点题数 (占比) | 分值分布 (20/25/30) | 平均通过率 | Python3 适性 (降维/快读/卡常) | 核心必刷题号 |",
    "|---|---:|---|---:|---|---|",
]
for c in algo["categories"]:
    sb = c["scoreBreakdown"]
    pb = c["pythonBreakdown"]
    lines.append(
        f"| **{c['category']}** | {c['primaryCount']} ({c['sharePercent']}%) | {sb['20']} / {sb['25']} / {sb['30']} | "
        f"{c['avgPassRate']*100:.1f}% | 🐍{pb['advantage']} / ⚡{pb['fast_io']} / ⚠️{pb['tight_limit']} | {', '.join(c['mustPracticeIds'])} |"
    )

lines += [
    "",
    "## 二、PAT 甲级英语语料定量分析（36,567 词全库统计）",
    "",
    f"> {eng['corpusStats']['insight']}",
    "",
    "### 8 大生死规范句式与 Python 3 代码直译表",
    "",
    "| 英文高频原句模式 | 中文精准含义 | Python 3 代码映射 | 典型真题 |",
    "|---|---|---|---|",
]
for s in eng["sentencePatterns"]:
    lines.append(f"| `{s['pattern']}` | {s['translation']} | {s['codingMapping']} | {s['exampleId']} |")

lines += ["", "### 5 大领域高频核心词汇清单（含真题词频）", ""]
for m in eng["lexiconModules"]:
    lines.append(f"#### {m['module']}（{m['count']} 词）")
    for w in m["words"]:
        lines.append(
            f"- **{w['word']}**（真题出现 {w['corpusCount']} 次，例题 {', '.join(w['exampleProblems'][:3])}）："
            f"{w['meaningZh']} —— *{w['examTip']}*"
        )
    lines.append("")

lines += ["## 三、12 套 PAT 甲级 Python 3 考场实战防坑模板", ""]
for t in algo["pythonTemplates"]:
    lines.append(f"### {t['title']}")
    lines.append(f"- **适用场景**：{t['whenToUse']}")
    for p in t["pitfalls"]:
        lines.append(f"- ⚠️ {p}")
    lines.append("```python\n" + t["code"].strip() + "\n```\n")

out = root / "PAT甲级2026冬考_Python3冲刺全攻略与知识点总报告.md"
out.write_text("\n".join(lines), encoding="utf-8")
print("Wrote report:", out, out.stat().st_size, "bytes")
