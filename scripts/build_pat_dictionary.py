import csv
import io
import json
import re
import tarfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(r"D:\桌面文件\作品集\PAT-Advanced-Coach")
PROCESSED = ROOT / "data" / "processed"
RAW_CACHE = ROOT / "data" / "raw_repos"
tgz_path = RAW_CACHE / "ecdict-0.0.4.tgz"

problems = json.loads((PROCESSED / "pat_problems_179.json").read_text(encoding="utf-8"))
eng_analysis = json.loads((PROCESSED / "pat_english_analysis.json").read_text(encoding="utf-8"))

# 1. Collect PAT domain-specific notes from pat_english_analysis.json + key compound terms
pat_special_notes = {
    "non-decreasing": {
        "phonetic": "ˌnɒn dɪˈkriːsɪŋ",
        "zh": "adj. 非递减的（即递增或相等：a[i] <= a[i+1]）",
        "patTip": "高频审题生死词！non-decreasing 允许相邻元素相等 (<=)，绝不等同于 strictly increasing (<)！",
    },
    "non-increasing": {
        "phonetic": "ˌnɒn ɪnˈkriːsɪŋ",
        "zh": "adj. 非递增的（即递减或相等：a[i] >= a[i+1]）",
        "patTip": "降序排序常见表述，允许相等 (>=)；对应 Python sort(reverse=True)。",
    },
    "level-order": {
        "phonetic": "ˈlevl ˈɔːdə",
        "zh": "n./adj. 层序遍历（广度优先 BFS 逐层访问）",
        "patTip": "树题最高频输出要求：使用 collections.deque 队列做 BFS 层序遍历。",
    },
    "postorder": {
        "phonetic": "ˌpəʊstˈɔːdə",
        "zh": "n./adj. 后序遍历（左子树 -> 右子树 -> 根）",
        "patTip": "后序序列的最后一个元素 post[-1] 必定是当前子树的根节点！",
    },
    "preorder": {
        "phonetic": "ˌpriːˈɔːdə",
        "zh": "n./adj. 前序/先序遍历（根 -> 左子树 -> 右子树）",
        "patTip": "前序序列的第一个元素 pre[0] 必定是当前子树的根节点！",
    },
    "inorder": {
        "phonetic": "ˌɪnˈɔːdə",
        "zh": "n./adj. 中序遍历（左子树 -> 根 -> 右子树）",
        "patTip": "二叉搜索树 (BST) 的中序遍历必定是有序递增序列！",
    },
    "min-heap": {
        "phonetic": "mɪn hiːp",
        "zh": "n. 小顶堆 / 最小堆（父节点 <= 子节点）",
        "patTip": "Python 标准库 heapq 默认即为小顶堆；完全二叉树数组下标 i 的子节点为 2*i 和 2*i+1（1-based）。",
    },
    "max-heap": {
        "phonetic": "mæks hiːp",
        "zh": "n. 大顶堆 / 最大堆（父节点 >= 子节点）",
        "patTip": "在 Python 中用 heapq 实现大顶堆只需把元素取负号 -x 入堆即可！",
    },
    "case-insensitive": {
        "phonetic": "keɪs ɪnˈsensətɪv",
        "zh": "adj. 不区分大小写的",
        "patTip": "读入字符串后立即统一 .lower() 或 .upper() 处理！",
    },
    "tie-breaker": {
        "phonetic": "ˈtaɪ breɪkə",
        "zh": "n. 破平局规则（第一关键字相同时的第二排序条件）",
        "patTip": "Python 直接用元组排序 key=lambda x: (主条件, 次条件) 一行解决！",
    },
    "lexicographically": {
        "phonetic": "ˌleksɪkəˈɡræfɪkli",
        "zh": "adv. 按字典序地",
        "patTip": "注意：数字序列按数值排 [2, 10] 与按字符串字典序排 ['10', '2'] 结果不同，看清是 sequence 还是 string！",
    },
}

for mod in eng_analysis.get("lexiconModules", []):
    for w in mod.get("words", []):
        key = w["word"].strip().lower()
        pat_special_notes[key] = {
            "phonetic": "",
            "zh": w["meaningZh"],
            "patTip": f"【{mod['module']}】{w['examTip']}",
        }

# 2. Scan all 179 PAT English problems for word frequencies & real example sentences
pat_word_counts = defaultdict(int)
pat_word_examples = defaultdict(list)

sentence_split_re = re.compile(r"(?<=[.?!])\s+|\n+")
word_token_re = re.compile(r"[a-zA-Z]+(?:-[a-zA-Z]+)?")

for p in problems:
    pid = p["id"]
    title = p["title"]
    content = p.get("contentEn", "")
    # Strip markdown code blocks before extracting natural sentences
    clean_md = re.sub(r"```[\s\S]*?```", " ", content)
    clean_md = re.sub(r"!\[[^\]]*\]\([^)]+\)", " ", clean_md)
    clean_md = re.sub(r"\$\$([^$]+)\$\$", r"\1", clean_md)

    for raw_sent in sentence_split_re.split(clean_md):
        sent = re.sub(r"\s+", " ", raw_sent).strip(" #*>-")
        tokens_in_sent = word_token_re.findall(sent)
        for tok in tokens_in_sent:
            lw = tok.lower()
            if len(lw) < 2:
                continue
            pat_word_counts[lw] += 1
            if (
                28 <= len(sent) <= 190
                and len(pat_word_examples[lw]) < 2
                and all(ex["pid"] != pid for ex in pat_word_examples[lw])
            ):
                pat_word_examples[lw].append(
                    {"pid": pid, "title": title, "sentence": sent}
                )

print("Unique PAT words (incl. hyphenated):", len(pat_word_counts))

# 3. Stream ecdict.csv from tar.gz and retain:
#    - ALL words appearing in PAT (or their base lemma)
#    - Top core CET4 / CET6 / KY / GK / high-frequency English words (frq <= 10000)
TAG_LABELS = {
    "zk": "中考",
    "gk": "高考",
    "cet4": "四级",
    "cet6": "六级",
    "ky": "考研",
    "toefl": "托福",
    "ielts": "雅思",
    "gre": "GRE",
}

def parse_lemma(exchange_str: str) -> str:
    if not exchange_str:
        return ""
    for part in exchange_str.split("/"):
        if part.startswith("0:"):
            return part[2:].strip().lower()
    return ""

def format_tags(tag_str: str, is_pat: bool, is_core_pat: bool):
    res = []
    if is_core_pat:
        res.append("PAT核心必背")
    elif is_pat:
        res.append("PAT真题词")
    for t in (tag_str or "").split():
        if t in TAG_LABELS and len(res) < 4:
            res.append(TAG_LABELS[t])
    return res

entries = {}
lemmas_needed = set()

with tarfile.open(tgz_path, "r:gz") as tf:
    f = tf.extractfile("package/assets/ecdict.csv")
    reader = csv.DictReader(io.TextIOWrapper(f, encoding="utf-8", errors="replace"))
    all_rows_by_word = {}
    for row in reader:
        w = (row.get("word") or "").strip()
        if not w or " " in w:
            continue
        lw = w.lower()
        frq = int(row["frq"]) if (row.get("frq") or "").isdigit() else 999999
        bnc = int(row["bnc"]) if (row.get("bnc") or "").isdigit() else 999999
        tag = row.get("tag") or ""
        trans = (row.get("translation") or "").strip()
        if not trans:
            continue

        in_pat = lw in pat_word_counts or lw in pat_special_notes
        is_common = (
            (0 < frq <= 10000)
            or (0 < bnc <= 8000)
            or any(k in tag for k in ("cet4", "cet6", "ky"))
        )
        if in_pat or is_common:
            lemma = parse_lemma(row.get("exchange") or "")
            if in_pat and lemma:
                lemmas_needed.add(lemma)
            entries[lw] = {
                "w": lw,
                "p": (row.get("phonetic") or "").strip(),
                "zh": trans.replace("\\n", "\n"),
                "en": (row.get("definition") or "").replace("\\n", "; ").strip()[:180],
                "l": lemma if lemma and lemma != lw else "",
                "t": format_tags(tag, in_pat, lw in pat_special_notes),
                "c": pat_word_counts.get(lw, 0),
            }

# Ensure any PAT special compound words or unfound PAT words are present or enriched
for lw, spec in pat_special_notes.items():
    if lw in entries:
        entries[lw]["patTip"] = spec["patTip"]
        if "PAT核心必背" not in entries[lw]["t"]:
            entries[lw]["t"].insert(0, "PAT核心必背")
        if not entries[lw]["p"] and spec["phonetic"]:
            entries[lw]["p"] = spec["phonetic"]
    else:
        entries[lw] = {
            "w": lw,
            "p": spec["phonetic"],
            "zh": spec["zh"],
            "en": "",
            "l": "",
            "t": ["PAT核心必背"],
            "c": pat_word_counts.get(lw, 0),
            "patTip": spec["patTip"],
        }

# Attach up to 2 concise real PAT corpus example sentences to words that appear in PAT
for lw, ex_list in pat_word_examples.items():
    if lw in entries and ex_list:
        entries[lw]["ex"] = ex_list

covered_pat = sum(1 for w in pat_word_counts if w in entries)
print(
    f"Total dictionary entries: {len(entries)} | PAT corpus coverage: {covered_pat}/{len(pat_word_counts)} ({covered_pat*100/len(pat_word_counts):.1f}%)"
)

out_path = PROCESSED / "pat_offline_dict.json"
out_path.write_text(
    json.dumps(entries, ensure_ascii=False, separators=(",", ":")),
    encoding="utf-8",
)
print("Saved pat_offline_dict.json size (MB):", round(out_path.stat().st_size / 1048576, 2))
