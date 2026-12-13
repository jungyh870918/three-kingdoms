# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""BFL FLUX.2 [pro] 로 참조 그림을 붙여 그린다 — 클라우드. 사용자 승인 범위 안에서만 돌린다.

jobs JSON (리스트): {"id", "prompt", "refs": [경로 …], "w", "h", "seeds": [..], "out"}
  refs 는 순서대로 input_image, input_image_2 … (최대 8). 각 참조는 1MP 이하로 줄여 JPEG 로 보낸다
  (BFL 은 참조마다 1MP 로 셈한다 — 크게 보내도 값만 같고 줄어든다).

usage: uv run art/tools/bfl_flux2.py JOBS.json [--model flux-2-pro] [--dry]
  키는 저장소 .env 의 BFL_API_KEY 를 읽기만 한다(출력 · 기록하지 않는다).
  결과: OUT/<id>__s<seed>.png + .json(프롬프트 · 참조 · 비용). 청구 비용은 art/factory/bfl_costs.jsonl 에 쌓는다.
"""
import argparse, base64, io, json, math, os, sys, time, datetime, urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser(); ap.add_argument("jobs"); ap.add_argument("--model", default="flux-2-pro")
ap.add_argument("--dry", action="store_true")
a = ap.parse_args()


def key():
    for line in (ROOT / ".env").read_text().splitlines():
        if line.startswith("BFL_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("BFL_API_KEY 가 .env 에 없다")


def ref_b64(path):
    im = Image.open(ROOT / path if not os.path.isabs(path) else path).convert("RGB")
    mp = im.width * im.height / 1048576
    if mp > 1:
        s = 1 / math.sqrt(mp); im = im.resize((int(im.width * s) // 16 * 16, int(im.height * s) // 16 * 16), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, "JPEG", quality=92)
    return base64.b64encode(b.getvalue()).decode(), im.size


def call(url, body=None, k=None, method="GET"):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"accept": "application/json", "Content-Type": "application/json", "x-key": k})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode())


jobs = json.load(open(a.jobs)); K = None if a.dry else key()
for j in jobs:
    out = ROOT / j["out"]; out.mkdir(parents=True, exist_ok=True)
    refs = [ref_b64(p) for p in j["refs"]]
    for seed in j["seeds"]:
        dst = out / f"{j['id']}__s{seed}.png"
        if dst.exists(): print("있음", dst.name); continue
        body = {"prompt": j["prompt"], "width": j["w"], "height": j["h"], "seed": seed, "output_format": "png",
                "safety_tolerance": 2, "disable_pup": j.get("disable_pup", True)}
        for i, (b, _) in enumerate(refs):
            body["input_image" if i == 0 else f"input_image_{i + 1}"] = b
        if a.dry:
            print("DRY", j["id"], seed, [s for _, s in refs]); continue
        t0 = time.time()
        r = call(f"https://api.bfl.ai/v1/{a.model}", body, K, "POST")
        poll = r.get("polling_url") or f"https://api.bfl.ai/v1/get_result?id={r['id']}"
        print(j["id"], seed, "접수", "cost", r.get("cost"), "in_mp", r.get("input_mp"), "out_mp", r.get("output_mp"), flush=True)
        while True:
            time.sleep(1.5)
            g = call(poll, None, K)
            st = g.get("status")
            if st == "Ready": break
            if st in ("Error", "Failed", "Request Moderated", "Content Moderated", "Task not found"):
                print("실패", st, json.dumps(g.get("details"))[:300]); break
            if time.time() - t0 > 600: print("시간 초과"); break
        if st != "Ready": continue
        img = urllib.request.urlopen(g["result"]["sample"], timeout=120).read()   # 서명 주소는 10분만 산다
        Image.open(io.BytesIO(img)).save(dst)
        meta = {"id": j["id"], "seed": seed, "model": a.model, "prompt": j["prompt"], "refs": j["refs"],
                "w": j["w"], "h": j["h"], "cost": g.get("cost", r.get("cost")), "secs": round(time.time() - t0, 1)}
        dst.with_suffix(".json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
        with open(ROOT / "art/factory/bfl_costs.jsonl", "a") as f:
            f.write(json.dumps({"at": datetime.datetime.now().isoformat(timespec="seconds"), "id": j["id"], "seed": seed,
                                "model": a.model, "cost": meta["cost"], "input_mp": r.get("input_mp"), "output_mp": r.get("output_mp")}) + "\n")
        print("받음", dst.name, meta["secs"], "s", "cost", meta["cost"], flush=True)
