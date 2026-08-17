#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/build_manifest.js [--names 조조,관우]
 *
 *  assets/portraits/candidates/ 와 source/ 를 실제로 훑어서
 *  assets/portraits/manifests/{이름}.json 을 다시 만든다.
 *
 *  손으로 파일을 지우거나 옮겼어도 다시 돌리면 사실과 맞는다.
 *  사람이 적은 칸(selected_candidate·notes·status)은 지우지 않고 이어받는다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const P = path.join(ROOT, 'assets', 'portraits');
const IMG = /\.(png|jpg|jpeg|webp)$/i;

function manifestPath(name) { return path.join(P, 'manifests', name + '.json'); }

function readManifest(name) {
  const p = manifestPath(name);
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

/* -------------------------------------------------------------------------
 *  한 사람 분 manifest 를 디스크에서 다시 세운다.
 *  patch 로 이번에 새로 안 것(생성 모델·시각·후보)을 얹는다.
 * ---------------------------------------------------------------------- */
function rebuild(name, patch = {}) {
  const prev = readManifest(name) || {};
  const dir = path.join(P, 'candidates', name);
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter(f => IMG.test(f)).sort()
    : [];

  /* 후보마다 이전 기록(씨앗·모델·메모)을 이름으로 이어 붙인다 */
  const prevBy = {};
  (prev.candidates || []).forEach(c => { prevBy[c.file] = c; });

  const candidates = files.map(f => {
    const st = fs.statSync(path.join(dir, f));
    return {
      file: f,
      bytes: st.size,
      ...(prevBy[f] || {}),
      file_ok: st.size > 1024,
      notes: (prevBy[f] && prevBy[f].notes) || '',
    };
  });

  /* 선택본이 source/ 에 있으면 상태를 올린다 */
  const sel = ['png', 'jpg', 'jpeg', 'webp']
    .map(e => path.join(P, 'source', `${name}.${e}`)).find(fs.existsSync);

  const promptFile = path.join('assets', 'portraits', 'prompts', 'final', name + '.txt');
  const hasPrompt = fs.existsSync(path.join(ROOT, promptFile));

  const merged = patch.candidates ? mergeCandidates(candidates, patch.candidates) : candidates;

  const m = {
    character_name: name,
    prompt_file: hasPrompt ? promptFile : null,
    prompt_sha: hasPrompt ? sha(path.join(ROOT, promptFile)) : null,
    generation_model: patch.generation_model || prev.generation_model || null,
    provider: patch.provider || prev.provider || null,
    created_at: prev.created_at || patch.created_at || null,
    updated_at: patch.updated_at || prev.updated_at || null,
    batch: patch.batch || prev.batch || null,
    size: patch.size || prev.size || null,
    candidates: merged,
    selected_candidate: prev.selected_candidate || null,
    source_file: sel ? path.relative(ROOT, sel) : null,
    status: statusOf(name, prev, merged, sel),
    notes: prev.notes || '',
    errors: patch.errors || prev.errors || [],
  };
  fs.mkdirSync(path.dirname(manifestPath(name)), { recursive: true });
  fs.writeFileSync(manifestPath(name), JSON.stringify(m, null, 2) + '\n');
  return m;
}

/* 이번 생성에서 알아낸 씨앗·모델을 디스크 목록에 얹는다.
 * 연습 모드(dry-run)처럼 그림 파일이 없는 후보는 planned 로 남겨 둔다 —
 * 무엇을 그리려 했는지가 사라지면 검수 시트를 만들 수 없다. */
function mergeCandidates(onDisk, fresh) {
  const by = {};
  fresh.forEach(c => { by[c.file] = c; });
  const merged = onDisk.map(c => ({ ...c, ...(by[c.file] || {}) }));
  const have = new Set(onDisk.map(c => c.file));
  fresh.filter(c => !have.has(c.file))
       .forEach(c => merged.push({ ...c, planned: true, file_ok: false }));
  return merged;
}

/* 사람이 정한 status 는 존중하되, 사실과 어긋나면 바로잡는다 */
function statusOf(name, prev, candidates, sel) {
  const artPath = path.join(ROOT, 'js', 'art.js');
  if (fs.existsSync(artPath) &&
      new RegExp(`['"]${name}['"]\\s*:`).test(fs.readFileSync(artPath, 'utf8'))) return 'pixelized';
  if (sel) return 'selected';
  if (candidates.some(c => c.file_ok)) return 'generated';
  if (candidates.length) return 'queued';   // 연습 모드로 계획만 서 있는 상태
  if (prev.status === 'queued') return 'queued';
  return 'none';
}

function sha(p) {
  return require('crypto').createHash('sha1')
    .update(fs.readFileSync(p)).digest('hex').slice(0, 12);
}

/* ── CLI ──────────────────────────────────────────────────────────── */
if (require.main === module) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--names');
  let names;
  if (i >= 0) names = argv[i + 1].split(',').map(s => s.trim()).filter(Boolean);
  else {
    const dir = path.join(P, 'candidates');
    names = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n =>
      fs.statSync(path.join(dir, n)).isDirectory()) : [];
  }
  if (!names.length) { console.log('후보 그림이 아직 없습니다.'); process.exit(0); }
  names.forEach(n => { const m = rebuild(n); console.log(`${n}: 후보 ${m.candidates.length}장 · ${m.status}`); });
  console.log(`manifest ${names.length}건 → assets/portraits/manifests/`);
}

module.exports = { rebuild, readManifest, manifestPath };
