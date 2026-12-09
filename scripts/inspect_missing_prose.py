import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

BASE = Path(r"D:\桌面文件\作品集\PAT-Advanced-Coach")
REPOS = BASE / "data" / "raw_repos"
PDIR = BASE / "data" / "raw_pintia" / "problems"

nw_dir = REPOS / "nwulqx_PAT" / "PAT-1-master" / "PAT甲级(Advanced Level)"
jk_dir = REPOS / "jerrykcode_PAT" / "PAT-Practise-master" / "PAT Advanced Level Practise"

nw_map = {}
for f in nw_dir.glob("*"):
    m = re.match(r"(\d{4})", f.name)
    if m:
        nw_map[m.group(1)] = f

jk_map = {}
for f in jk_dir.rglob("Solution.md"):
    m = re.match(r"(\d{4})", f.parent.name)
    if m:
        jk_map[m.group(1)] = f

missing = []
for i in range(1001, 1180):
    num = f"{i:04d}"
    if num not in nw_map and num not in jk_map:
        missing.append(num)

print(f"nw_map={len(nw_map)}, jk_map={len(jk_map)}, union={179 - len(missing)}, missing={len(missing)}")
for num in missing:
    raw = json.loads((PDIR / f"{num}.json").read_text(encoding="utf-8"))
    psp = raw["problemSetProblem"]
    cfg = psp.get("problemConfig", {}).get("programmingProblemConfig", {})
    jz_files = list((REPOS / "jinzcdev_pintia" / "pintia-solutions-main" / "PAT_(Advanced_Level)_Practice").rglob(f"{num}*"))
    jz_code = jz_files[0].read_text(encoding="utf-8", errors="replace") if jz_files else ""
    first_para = psp["content"].split("### Input Specification")[0].strip().replace("\n", " ")
    print(f"--- {num} | {psp['title']} | score={psp['score']} | tl={cfg.get('timeLimit')}ms ---")
    print("  DESC:", first_para[:280])
    print("  CODE HEAD:", jz_code[:220].replace("\n", " // "))
