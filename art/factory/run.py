"""TK 로컬 아트 팩토리 — 모델을 한 번 올리고 작업 목록을 차례로 굽는다.

실행 (mflux 도구 venv 의 파이썬으로):
    ~/.local/share/uv/tools/mflux/bin/python art/factory/run.py art/factory/jobs/<file>.json [--only ID,ID] [--force]

작업 파일은 JSON 배열. 한 작업:
    {
      "id":    "TK_PROP_CANDLESTAND_101",      # 자산 ID (BIBLE §5 명명 규칙)
      "style": "prop",                         # styles.json 의 키 — 앞에 붙는 공통 화풍
      "prompt": "...",                         # 이 자산만의 내용
      "w": 768, "h": 1024,                     # 16 의 배수
      "seeds": [1, 2, 3, 4],                   # 후보 수 = 시드 수
      "steps": 9,                              # Turbo 기본 9
      "init": "path.png", "strength": 0.55,    # (선택) img2img — 구도·지형을 붙잡을 때
      "out": "art/factory/candidates/prop"     # 저장 폴더
    }

산출: <out>/<id>__s<seed>.png  +  같은 이름의 .json (프롬프트 · 시드 · 설정 · 걸린 시간)
이미 있는 파일은 건너뛴다(--force 로 덮어쓴다). 그래서 중간에 끊겨도 다시 돌리면 이어서 굽는다.
모든 산출은 art/factory/registry.jsonl 에 한 줄씩 남는다 — 승인 여부는 review 단계에서 붙인다.
"""
import argparse, gc, json, os, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FACTORY = ROOT / "art" / "factory"
MODEL = os.environ.get("TK_ZIMAGE_MODEL", "filipstrand/Z-Image-Turbo-mflux-4bit")

ap = argparse.ArgumentParser()
ap.add_argument("jobs", nargs="+")
ap.add_argument("--only", default="")
ap.add_argument("--force", action="store_true")
a = ap.parse_args()

styles = json.loads((FACTORY / "styles.json").read_text(encoding="utf-8"))
jobs = []
for f in a.jobs:
    jobs += json.loads(Path(f).read_text(encoding="utf-8"))
if a.only:
    keep = set(a.only.split(","))
    jobs = [j for j in jobs if j["id"] in keep]

def target(j, seed):
    out = ROOT / j["out"]
    return out / f'{j["id"]}__s{seed}.png'

todo = [(j, s) for j in jobs for s in j.get("seeds", [1]) if a.force or not target(j, s).exists()]
print(f"[factory] {len(jobs)} jobs, {len(todo)} images to make", flush=True)
if not todo:
    sys.exit(0)

from mflux.models.common.config import ModelConfig
from mflux.models.z_image import ZImage

t0 = time.time()
model = ZImage(model_config=ModelConfig.z_image_turbo(), model_path=MODEL)
print(f"[factory] model loaded in {time.time()-t0:.1f}s", flush=True)

reg = open(FACTORY / "registry.jsonl", "a", encoding="utf-8")
for i, (j, seed) in enumerate(todo, 1):
    st = styles.get(j.get("style", ""), {})
    prompt = ", ".join(x for x in [st.get("pre", ""), j["prompt"], st.get("post", "")] if x)
    path = target(j, seed)
    path.parent.mkdir(parents=True, exist_ok=True)
    kw = dict(seed=seed, prompt=prompt, num_inference_steps=j.get("steps", 9),
              width=j.get("w", 1024), height=j.get("h", 1024))
    if j.get("init"):
        kw["image_path"] = str(ROOT / j["init"])
        kw["image_strength"] = j.get("strength", 0.5)
    t = time.time()
    img = model.generate_image(**kw)
    img.save(path=str(path))
    dt = time.time() - t
    meta = {"id": j["id"], "seed": seed, "file": str(path.relative_to(ROOT)), "style": j.get("style"),
            "prompt": prompt, "w": kw["width"], "h": kw["height"], "steps": kw["num_inference_steps"],
            "init": j.get("init"), "strength": j.get("strength") if j.get("init") else None,
            "model": MODEL, "backend": "mflux z-image-turbo", "secs": round(dt, 1),
            "made": time.strftime("%Y-%m-%dT%H:%M:%S"), "status": "candidate"}
    path.with_suffix(".json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    reg.write(json.dumps(meta, ensure_ascii=False) + "\n"); reg.flush()
    print(f"[factory] {i}/{len(todo)} {path.name} {dt:.1f}s", flush=True)
    gc.collect()
print(f"[factory] done in {time.time()-t0:.0f}s", flush=True)
