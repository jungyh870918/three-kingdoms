/* =========================================================================
 *  이미지 생성기 붙이기
 *
 *  Claude Code 가 지휘하고, 실제 그림은 바깥 생성기가 그린다.
 *  생성기가 바뀌어도 위층(generate_batch.js)은 그대로 두려고 한 겹 감쌌다.
 *
 *    bfl        FLUX 를 만든 Black Forest Labs 의 공식 API   BFL_API_KEY
 *    replicate  Replicate 에 올라온 FLUX 계열 모델           REPLICATE_API_TOKEN
 *    openai     gpt-image-1                                  OPENAI_API_KEY
 *    dryrun     아무 데도 부르지 않고 요청 내용만 적어 둔다 (열쇠 없이 점검용)
 *
 *  ※ 열쇠는 코드에 적지 않는다. .env 나 환경변수에서만 읽는다.
 *  ※ FLUX MCP 로 붙이는 길은 docs/flux-mcp-setup.md 에 따로 적었다.
 *     MCP 는 Claude Code 안에서 도구로 부르는 방식이라 이 스크립트가 아니라
 *     Claude 가 직접 호출한다. 그때도 프롬프트·저장 위치·manifest 규칙은 같다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..', '..');

/* ── .env 읽기 (의존성 없이) ───────────────────────────────────────── */
function loadEnv() {
  const p = path.join(ROOT, '.env');
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const v = m[2].replace(/^["']|["']$/g, '');
    if (v && !process.env[m[1]]) process.env[m[1]] = v;
  }
}
loadEnv();

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchBuffer(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`이미지를 받지 못했습니다 (HTTP ${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}

/* =========================================================================
 *  BFL —  FLUX 공식 API
 *  POST  https://api.bfl.ai/v1/{model}      →  { id, polling_url }
 *  GET   polling_url                        →  { status, result:{ sample } }
 *  응답 모양이 바뀌었을 수 있으니 예상과 다르면 원문을 그대로 보여 준다.
 * ========================================================================= */
const bfl = {
  key: 'BFL_API_KEY',
  defaultModel: 'flux-pro-1.1',
  async generate({ prompt, width, height, seed, model }) {
    const k = process.env.BFL_API_KEY;
    if (!k) throw new Error('BFL_API_KEY 가 없습니다. .env 를 채워 주세요.');
    const mdl = model || bfl.defaultModel;

    const res = await fetch(`https://api.bfl.ai/v1/${mdl}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-key': k, accept: 'application/json' },
      body: JSON.stringify({
        prompt, width, height, seed,
        output_format: 'png',
        prompt_upsampling: false,   // 우리 프롬프트를 생성기가 멋대로 늘리지 않게
        safety_tolerance: 2,
      }),
    });
    const txt = await res.text();
    if (!res.ok) throw new Error(`BFL 요청 거절 (HTTP ${res.status}): ${txt.slice(0, 400)}`);
    let job;
    try { job = JSON.parse(txt); } catch { throw new Error(`BFL 응답을 읽지 못했습니다: ${txt.slice(0, 400)}`); }
    const poll = job.polling_url || `https://api.bfl.ai/v1/get_result?id=${job.id}`;

    for (let i = 0; i < 90; i++) {          // 최대 3분
      await sleep(2000);
      const r = await fetch(poll, { headers: { 'x-key': k, accept: 'application/json' } });
      const t = await r.text();
      let j; try { j = JSON.parse(t); } catch { continue; }
      const st = String(j.status || '').toLowerCase();
      if (st === 'ready' || j.result?.sample) {
        const url = j.result?.sample || j.result?.url;
        if (!url) throw new Error(`BFL 이 다 그렸다는데 그림 주소가 없습니다: ${t.slice(0, 400)}`);
        return { buffer: await fetchBuffer(url), meta: { model: mdl, id: job.id, seed } };
      }
      if (['error', 'failed', 'content_moderated', 'request_moderated'].includes(st))
        throw new Error(`BFL 생성 실패 (${j.status}): ${t.slice(0, 400)}`);
    }
    throw new Error('BFL 이 3분 안에 끝내지 못했습니다.');
  },
};

/* =========================================================================
 *  Replicate —  모델 슬러그는 REPLICATE_MODEL 로 바꿔 쓸 수 있다.
 * ========================================================================= */
const replicate = {
  key: 'REPLICATE_API_TOKEN',
  defaultModel: 'black-forest-labs/flux-1.1-pro',
  async generate({ prompt, width, height, seed, model }) {
    const k = process.env.REPLICATE_API_TOKEN;
    if (!k) throw new Error('REPLICATE_API_TOKEN 이 없습니다. .env 를 채워 주세요.');
    const mdl = model || process.env.REPLICATE_MODEL || replicate.defaultModel;

    const res = await fetch(`https://api.replicate.com/v1/models/${mdl}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${k}`, 'Content-Type': 'application/json', Prefer: 'wait' },
      body: JSON.stringify({ input: { prompt, width, height, seed, output_format: 'png' } }),
    });
    const txt = await res.text();
    if (!res.ok) throw new Error(`Replicate 요청 거절 (HTTP ${res.status}): ${txt.slice(0, 400)}`);
    let j = JSON.parse(txt);

    for (let i = 0; i < 90 && j.status !== 'succeeded'; i++) {
      if (j.status === 'failed' || j.status === 'canceled')
        throw new Error(`Replicate 생성 실패: ${j.error || j.status}`);
      await sleep(2000);
      const r = await fetch(j.urls.get, { headers: { Authorization: `Bearer ${k}` } });
      j = await r.json();
    }
    const url = Array.isArray(j.output) ? j.output[0] : j.output;
    if (!url) throw new Error('Replicate 가 그림 주소를 주지 않았습니다.');
    return { buffer: await fetchBuffer(url), meta: { model: mdl, id: j.id, seed } };
  },
};

/* =========================================================================
 *  OpenAI gpt-image-1 —  크기가 정해져 있어 세로 초상은 1024x1536 을 쓴다.
 * ========================================================================= */
const openai = {
  key: 'OPENAI_API_KEY',
  defaultModel: 'gpt-image-1',
  async generate({ prompt, model }) {
    const k = process.env.OPENAI_API_KEY;
    if (!k) throw new Error('OPENAI_API_KEY 가 없습니다. .env 를 채워 주세요.');
    const mdl = model || openai.defaultModel;
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: mdl, prompt, size: '1024x1536', n: 1 }),
    });
    const txt = await res.text();
    if (!res.ok) throw new Error(`OpenAI 요청 거절 (HTTP ${res.status}): ${txt.slice(0, 400)}`);
    const j = JSON.parse(txt);
    const d = j.data && j.data[0];
    if (d?.b64_json) return { buffer: Buffer.from(d.b64_json, 'base64'), meta: { model: mdl } };
    if (d?.url) return { buffer: await fetchBuffer(d.url), meta: { model: mdl } };
    throw new Error(`OpenAI 응답에 그림이 없습니다: ${txt.slice(0, 400)}`);
  },
};

/* =========================================================================
 *  dryrun —  열쇠 없이 파이프라인만 점검한다.
 *  그림 대신 .request.json 을 남긴다. 실제로 무엇을 보낼 셈이었는지 그대로 보인다.
 * ========================================================================= */
const dryrun = {
  key: null,
  defaultModel: '(dry-run)',
  async generate({ prompt, width, height, seed, name, index }) {
    return {
      buffer: null,
      request: { name, index, width, height, seed, prompt },
      meta: { model: '(dry-run)', seed },
    };
  },
};

const PROVIDERS = { bfl, replicate, openai, dryrun };

/* 환경변수를 보고 쓸 수 있는 생성기를 고른다 */
function autoPick() {
  for (const n of ['bfl', 'replicate', 'openai']) {
    if (PROVIDERS[n].key && process.env[PROVIDERS[n].key]) return n;
  }
  return 'dryrun';
}

module.exports = { PROVIDERS, autoPick, loadEnv };
