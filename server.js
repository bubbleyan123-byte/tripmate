/**
 * TripMate 本地开发服务器
 * 1) 静态托管 index.html / assets
 * 2) /api/generate 代理 DeepSeek，避免 API key 暴露在浏览器里
 *
 * 启动：$env:DEEPSEEK_API_KEY="sk-..." ; node server.js
 * 或者把 key 写进同目录的 deepseek.key 文件（一行）
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = process.env.PORT || 8787;
// 公网部署时必须监听 0.0.0.0，本地也兼容
const HOST = process.env.HOST || '0.0.0.0';

// 默认配置，可被 ai.config.json / 环境变量覆盖
const DEFAULT_CONFIG = {
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com/chat/completions',
  model: 'deepseek-chat',
  keyEnv: 'DEEPSEEK_API_KEY',
  keyFile: 'deepseek.key',
  jsonMode: true
};

function loadConfig() {
  const cfg = Object.assign({}, DEFAULT_CONFIG);
  const f = path.join(ROOT, 'ai.config.json');
  if (fs.existsSync(f)) {
    try {
      Object.assign(cfg, JSON.parse(fs.readFileSync(f, 'utf8')));
    } catch (e) {
      console.log('ai.config.json 解析失败，用默认配置');
    }
  }
  if (process.env.AI_BASE_URL) cfg.baseUrl = process.env.AI_BASE_URL;
  if (process.env.AI_MODEL) cfg.model = process.env.AI_MODEL;
  if (process.env.AI_PROVIDER) cfg.provider = process.env.AI_PROVIDER;
  return cfg;
}

const CONFIG = loadConfig();

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

const CATS = ['证件与钱', '电子设备', '衣物鞋帽', '洗护与药品', '行程事务'];
const STAGES = ['d7', 'd3', 'd1', 'day', 'ontrip', 'back'];

const SYSTEM_PROMPT = `你是 TripMate 的出行准备助手，服务对象是中国大学生。
任务：根据用户的行程，补充个性化的出行准备清单条目。

【输出格式】
只输出 JSON，不要解释：
{"items":[{"cat":"类别","title":"条目","stage":"时点","imp":"重要度","reason":"为什么要带"}]}
reason 不超过 20 个汉字，说清这条对这个行程的作用，不要写"必备"这种空话。

【字段取值】
cat：证件与钱 / 电子设备 / 衣物鞋帽 / 洗护与药品 / 行程事务
stage：d7 / d3 / d1 / day / ontrip / back
imp：must / maybe

【条目写法】
- title 不超过 18 个汉字，必须是「具体的物品」或「具体的动作」
- 正例：分装瓶（100ml 以内）、查退潮时间、头灯备用电池、给绿植浇水
- 反例（严禁输出）：同行人数带来的额外需求、交通方式对应的东西、目的地类型特有的事、住宿、天气、其他注意事项
- 绝不编造订单号、票价、酒店名称、具体地址

【数量】
3 到 6 条，其中 imp=must 的最多 4 条，其余一律标 maybe。
若现有清单已覆盖常规物品，不要返回空数组，改为输出细化的、行程特有的、或出发前的准备动作。

【去重】
不要重复 existing 里已有的条目（判断时忽略括号里的补充说明）。

【思考角度】
下面只是你思考时该兼顾的角度，严禁把这些角度名称本身写成条目：
- 备注里提到的每件事（要带的东西、身体状况、要办的事）
- 天气对应的防护（雨 / 高温 / 低温）
- 同行人数带来的额外需求（充电器数量、AA 分账、轮流看行李）
- 交通方式对应的东西（高铁的取票证件、自驾的驾照与停车、飞机的登机牌与液体限制）
- 目的地类型特有的事（海边的退潮时间、爬山的头灯护膝、看展的预约码）

【mode=update】
只补充因为这次行程变化而新增的条目。`;

function readKey() {
  if (CONFIG.provider === 'ollama') return 'local';
  if (process.env[CONFIG.keyEnv]) return process.env[CONFIG.keyEnv].trim();
  if (process.env.AI_API_KEY) return process.env.AI_API_KEY.trim();
  const f = path.join(ROOT, CONFIG.keyFile || 'deepseek.key');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  return '';
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const limit = AI_BODY_LIMIT;
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) {
      reject(new Error('body_too_large'));
      req.resume();
      return;
    }
    let buf = '';
    let done = false;
    req.on('data', (c) => {
      if (done) return;
      buf += c;
      if (buf.length > limit) {
        done = true;
        reject(new Error('body_too_large'));
        req.resume();
      }
    });
    req.on('end', () => { if (!done) resolve(buf); });
    req.on('error', reject);
  });
}

// 公网部署只暴露前端页面与 assets，避免 server.js / 密钥 / 配置被直接下载
function isPublicPath(p) {
  if (p === '/' || p === '/index.html') return true;
  if (p.indexOf('/assets/') !== 0) return false;
  if (p.indexOf('..') > -1) return false;
  return /\.(css|js|svg|png|jpg|jpeg|webp|ico|woff2?)$/i.test(p);
}

// 公网保护：总开关、并发、超时、请求体与输出上限
const AI_ENABLED = String(process.env.AI_ENABLED || 'true').toLowerCase() !== 'false';
const AI_MAX_CONCURRENCY = Math.max(1, Number(process.env.AI_MAX_CONCURRENCY || 2));
const AI_TIMEOUT_MS = Math.max(1000, Number(process.env.AI_TIMEOUT_MS || 40000));
const AI_BODY_LIMIT = Math.max(1024, Number(process.env.AI_BODY_LIMIT || 32768));
const AI_MAX_OUTPUT = Math.max(100, Number(process.env.AI_MAX_OUTPUT || 800));
let aiInFlight = 0;

// 日志脱敏：绝不把密钥或请求头写进日志
function scrub(text) {
  return String(text || '')
    .replace(/sk-[A-Za-z0-9_-]{6,}/g, 'sk-***')
    .replace(/Bearer\s+\S+/gi, 'Bearer ***')
    .slice(0, 200);
}

const META_WORDS = ['带来的', '对应的', '特有的事', '额外需求', '注意事项', '方面', '相关物品', '其他'];
function isMetaTitle(title) {
  if (title.length > 24) return true;
  return META_WORDS.some((w) => title.indexOf(w) > -1);
}

function sanitize(raw, existingTitles, body) {
  if (!raw || !Array.isArray(raw.items)) return [];
  const seen = new Set(existingTitles.map(normalize));

  // 模型常把上下文里的字段名当条目吐出来，直接拦掉
  const blocked = new Set(['住宿', '天气', '交通', '备注', '同行人数', '场景', '目的地', '行程']);
  const t = (body && body.trip) || {};
  [t.dest, t.scene, t.note].forEach((v) => {
    if (v && String(v).length <= 6) blocked.add(normalize(v));
  });

  const out = [];
  let mustCount = 0;
  for (const it of raw.items) {
    if (!it || typeof it.title !== 'string') continue;
    const title = it.title.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!title) continue;
    if (isMetaTitle(title)) continue;
    const key = normalize(title);
    if (seen.has(key) || blocked.has(key)) continue;
    seen.add(key);

    // 必带名额有限，防止 AI 把进度分母撑爆
    let imp = it.imp === 'must' ? 'must' : 'maybe';
    if (imp === 'must') {
      if (mustCount >= 4) imp = 'maybe';
      else mustCount++;
    }

    out.push({
      cat: CATS.indexOf(it.cat) > -1 ? it.cat : '行程事务',
      title,
      stage: STAGES.indexOf(it.stage) > -1 ? it.stage : 'd1',
      imp,
      reason: typeof it.reason === 'string' ? it.reason.trim().slice(0, 30) : ''
    });
    if (out.length >= 6) break;
  }
  return out;
}

function normalize(s) {
  return String(s).replace(/[（(].*?[)）]/g, '').replace(/[\s，,、。]/g, '');
}

function buildUserMessage(body) {
  const t = body.trip || {};
  const existing = Array.isArray(body.existing) ? body.existing : [];
  return JSON.stringify({
    mode: body.mode === 'update' ? 'update' : 'fill',
    trip: {
      目的地: t.dest || '未填',
      天数: t.days || null,
      住几晚: t.nights || null,
      交通: t.transport || [],
      同行人数: t.people == null ? 1 : t.people,
      场景: t.scene || '未填',
      住宿: t.lodging === 'guest' ? '亲友家'
        : t.lodging === 'none' ? '不过夜'
        : t.lodging === 'home' ? '自己家'
        : t.lodging === 'custom' ? (t.lodgingNote || '其他') : '酒店民宿',
      天气: t.weather || [],
      备注: t.note || ''
    },
    existing: existing
  });
}

function sendUpstream(payload) {
  const headers = { 'Content-Type': 'application/json' };
  const key = readKey();
  if (key && key !== 'local') headers.Authorization = 'Bearer ' + key;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  return fetch(CONFIG.baseUrl, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(payload),
    signal: controller.signal
  }).finally(() => clearTimeout(timer));
}

// 免费额度常见 429 / 5xx，自动再试一次
async function callWithRetry(payload) {
  let r = await sendUpstream(payload);
  if (r.status === 429 || r.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    r = await sendUpstream(payload);
  }
  return r;
}

async function handleGenerate(req, res) {
  // 统一 AI 服务：只使用服务器配置的密钥，忽略请求方传入的任何密钥头
  if (!AI_ENABLED) {
    sendJson(res, 503, {
      error: 'ai_disabled',
      message: 'AI 服务暂时关闭，基础清单仍可使用'
    });
    return;
  }

  if (!readKey()) {
    sendJson(res, 503, {
      error: 'ai_unavailable',
      message: 'AI 服务暂时不可用，基础清单仍可使用'
    });
    return;
  }

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (e) {
    if (e && e.message === 'body_too_large') {
      sendJson(res, 413, { error: 'too_large', message: '请求内容过大' });
      return;
    }
    sendJson(res, 400, { error: 'bad_json' });
    return;
  }

  // 全站最多同时进行 2 个 AI 请求
  if (aiInFlight >= AI_MAX_CONCURRENCY) {
    res.writeHead(429, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '3'
    });
    res.end(JSON.stringify({ error: 'busy', message: 'AI 正在处理其他请求，请稍后再试' }));
    return;
  }

  aiInFlight += 1;
  try {
    const existing = Array.isArray(body.existing) ? body.existing : [];
    let userMsg = buildUserMessage(body);
    if (body.mode === 'instruct' && body.instruction) {
      userMsg = '用户新指令：' + String(body.instruction).slice(0, 120) +
        '\n当前行程与清单：' + userMsg +
        '\n如果这条指令改变了出行天数，请在 days 字段给出新的整数天数，没变就给 null。' +
        '\nitems 只列因该指令新增的条目，不要重复现有条目。' +
        '\n输出格式：{"days": 3, "items": [ ... ]}';
    }

    const payload = {
      model: CONFIG.model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMsg }
      ],
      temperature: 0.7,
      max_tokens: AI_MAX_OUTPUT
    };
    if (CONFIG.jsonMode) payload.response_format = { type: 'json_object' };

    let r = await callWithRetry(payload);
    let text = await r.text();

    // 部分 OpenAI 兼容服务不认 response_format，去掉再试一次
    if (!r.ok && r.status === 400 && payload.response_format) {
      delete payload.response_format;
      r = await sendUpstream(payload);
      text = await r.text();
    }

    if (!r.ok) {
      console.warn('AI upstream error:', r.status);
      sendJson(res, 502, { error: 'ai_failed', message: 'AI 服务暂时不可用' });
      return;
    }

    const data = JSON.parse(text);
    const content = data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content : '';
    let parsed = {};
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      const m = content.match(/\{[\s\S]*\}/);
      parsed = m ? JSON.parse(m[0]) : {};
    }

    const items = sanitize(parsed, existing, body);
    let days = null;
    if (body.mode === 'instruct') {
      const d = Number(parsed.days);
      if (Number.isInteger(d) && d >= 1 && d <= 60) days = d;
    }
    sendJson(res, 200, { items: items, days: days });
  } catch (e) {
    if (e && e.name === 'AbortError') {
      sendJson(res, 504, { error: 'timeout', message: 'AI 响应超时，请稍后再试' });
      return;
    }
    console.warn('AI request failed:', scrub(e && e.message));
    sendJson(res, 502, { error: 'ai_failed', message: 'AI 服务暂时不可用' });
  } finally {
    aiInFlight -= 1;
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/api/health') {
    sendJson(res, 200, { ok: true, ai: AI_ENABLED && !!readKey() });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/generate') {
    handleGenerate(req, res);
    return;
  }

  let p;
  try {
    p = decodeURIComponent(req.url.split('?')[0]);
  } catch (e) {
    p = '';
  }
  if (p === '/') p = '/index.html';

  if (!isPublicPath(p)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('not found');
    return;
  }

  const file = path.join(ROOT, p);
  const rel = path.relative(ROOT, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    res.writeHead(403);
    res.end();
    return;
  }

  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    });
    res.end(buf);
  });
});

server.listen(PORT, HOST, () => {
  const has = readKey() ? '已检测到 key' : '未检测到 key（AI 会降级为规则库）';
  console.log('TripMate 已启动: http://127.0.0.1:' + PORT);
  if (HOST === '0.0.0.0') console.log('局域网访问: http://<本机IP>:' + PORT);
  console.log('模型: ' + CONFIG.provider + ' / ' + CONFIG.model + '  ' + has);
});
