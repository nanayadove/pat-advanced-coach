import os
import re
import io
import json
import time
import zipfile
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
RAW_PINTIA_DIR = DATA_DIR / "raw_pintia"
RAW_REPOS_DIR = DATA_DIR / "raw_repos"

RAW_PINTIA_DIR.mkdir(parents=True, exist_ok=True)
RAW_REPOS_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {
    "Accept": "application/json;charset=UTF-8",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
}

PROBLEM_SET_ID = "994805342720868352"


def fetch_json(url: str, retries: int = 6) -> dict:
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8", errors="replace"))
        except urllib.error.HTTPError as e:
            last_err = e
            if e.code == 429:
                wait_s = 3.0 * (attempt + 1)
                time.sleep(wait_s)
            else:
                time.sleep(1.0 * (attempt + 1))
        except Exception as e:
            last_err = e
            time.sleep(1.0 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}: {last_err}")


def crawl_pintia_problems():
    print("[1/3] Fetching Pintia PAT (Advanced Level) problem list...")
    all_summaries = []
    page = 0
    limit = 100
    while True:
        url = f"https://pintia.cn/api/problem-sets/{PROBLEM_SET_ID}/exam-problem-list?problem_type=PROGRAMMING&page={page}&limit={limit}"
        data = fetch_json(url)
        batch = data.get("problemSetProblems", [])
        total = data.get("total", 0)
        all_summaries.extend(batch)
        print(f"  Page {page}: got {len(batch)} items (accumulated {len(all_summaries)}/{total})")
        if not batch or len(all_summaries) >= total:
            break
        page += 1

    summary_map = {item["id"]: item for item in all_summaries}
    (RAW_PINTIA_DIR / "problem_list.json").write_text(
        json.dumps(all_summaries, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    print(f"[2/3] Fetching full statements & configs for {len(all_summaries)} problems...")
    details_dir = RAW_PINTIA_DIR / "problems"
    details_dir.mkdir(parents=True, exist_ok=True)

    def fetch_one(item):
        pid = item["id"]
        label = item["label"]
        cache_file = details_dir / f"{label}.json"
        if cache_file.exists() and cache_file.stat().st_size > 200:
            return label, json.loads(cache_file.read_text(encoding="utf-8"))
        url = f"https://pintia.cn/api/problem-sets/{PROBLEM_SET_ID}/exam-problems/{pid}"
        det = fetch_json(url)
        # Merge acceptCount / submitCount from summary list
        det["_summary"] = summary_map.get(pid, {})
        cache_file.write_text(json.dumps(det, ensure_ascii=False, indent=2), encoding="utf-8")
        time.sleep(0.45)
        return label, det

    fetched = {}
    with ThreadPoolExecutor(max_workers=2) as ex:
        futures = [ex.submit(fetch_one, item) for item in all_summaries]
        done_cnt = 0
        for fut in as_completed(futures):
            label, det = fut.result()
            fetched[label] = det
            done_cnt += 1
            if done_cnt % 25 == 0 or done_cnt == len(all_summaries):
                print(f"  Progress: {done_cnt}/{len(all_summaries)} problems fetched")

    return fetched


def download_solution_repos():
    print("[3/3] Downloading authoritative open-source PAT Advanced solution repositories...")
    repos = [
        ("liuchuo_PAT", "https://codeload.github.com/liuchuo/PAT/zip/refs/heads/master"),
        ("nwulqx_PAT", "https://codeload.github.com/nwulqx/PAT-1/zip/refs/heads/master"),
        ("jinzcdev_pintia", "https://codeload.github.com/jinzcdev/pintia-solutions/zip/refs/heads/main"),
    ]
    for name, url in repos:
        target_dir = RAW_REPOS_DIR / name
        marker = target_dir / ".extracted_ok"
        if marker.exists():
            print(f"  {name}: already cached")
            continue
        print(f"  Downloading {name} from {url} ...")
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=90) as resp:
            raw_bytes = resp.read()
        print(f"  Downloaded {len(raw_bytes) / 1024 / 1024:.2f} MB, extracting...")
        target_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            zf.extractall(target_dir)
        marker.write_text("ok", encoding="utf-8")
        print(f"  {name}: extracted successfully")


if __name__ == "__main__":
    fetched = crawl_pintia_problems()
    download_solution_repos()
    print(f"DONE! Total Pintia problems crawled: {len(fetched)}")
