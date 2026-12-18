(function (global) {
  'use strict';

  /**
   * 长期可用云同步模块 (Supabase Free Tier)
   * 1. 便捷默认：内置默认用户名/口令与可选预设（部署个人版时填一次 PRESET_SUPABASE 即可全端免填）
   * 2. 智能识别：支持仅填 Project Ref 自动补全域名、一键智能粘贴识别 URL + Key、一键复制建表 SQL、一键测试连接、一键生成换机直连链接
   * 3. 鉴权与安全：用户名 + 口令 -> 本地 SHA-256 派生唯一 sync_key，优先走 RLS 安全 RPC，自动兼容基础表接口
   */
  const CONFIG_KEY = 'energy-can-cloud-config';

  // 若你自己部署私人版（如 Cloudflare Pages），可直接在此预填你的 Supabase 地址和 Key，以后所有设备免填：
  const PRESET_SUPABASE = {
    endpoint: '',
    anonKey: '',
    username: 'my-can',
    pin: '888888',
    autoSync: true
  };

  const INIT_SQL = `-- 在 Supabase 左侧 SQL Editor 粘贴并点击 Run 即可完成初始化
create table if not exists public.energy_can_vault (
  sync_key text primary key,
  username text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.energy_can_vault enable row level security;

create or replace function public.upsert_energy_vault(
  p_sync_key text,
  p_username text,
  p_payload jsonb
) returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
begin
  insert into public.energy_can_vault (sync_key, username, payload, updated_at)
  values (p_sync_key, p_username, p_payload, v_now)
  on conflict (sync_key) do update
    set username = excluded.username,
        payload = excluded.payload,
        updated_at = v_now;
  return v_now;
end;
$$;

create or replace function public.get_energy_vault(p_sync_key text)
returns table (payload jsonb, updated_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select payload, updated_at
  from public.energy_can_vault
  where sync_key = p_sync_key
  limit 1;
$$;

grant execute on function public.upsert_energy_vault(text, text, jsonb) to anon, authenticated;
grant execute on function public.get_energy_vault(text) to anon, authenticated;`;

  const statusListeners = new Set();
  let currentStatus = 'idle'; // idle | syncing | synced | offline | error

  function setStatus(next) {
    currentStatus = next;
    statusListeners.forEach((fn) => {
      try {
        fn(next);
      } catch (_) {}
    });
  }

  function getStatus() {
    return currentStatus;
  }

  function subscribeStatus(fn) {
    statusListeners.add(fn);
    return () => statusListeners.delete(fn);
  }

  function normalizeEndpoint(url) {
    let s = String(url || '').trim();
    if (!s) return '';
    // 仅粘贴了 Supabase Project Ref（例如 abcdefghijklmnop）时自动补全完整地址
    if (/^[a-z0-9]{12,32}$/i.test(s)) {
      return `https://${s.toLowerCase()}.supabase.co`;
    }
    if (!/^https?:\/\//i.test(s)) {
      s = 'https://' + s;
    }
    // 去除误粘贴的 /rest/v1 等后缀路径
    s = s.replace(/\/rest\/v1.*$/i, '');
    return s.replace(/\/+$/, '');
  }

  function getDefaultConfig() {
    return {
      endpoint: normalizeEndpoint(PRESET_SUPABASE.endpoint),
      anonKey: String(PRESET_SUPABASE.anonKey || '').trim(),
      username: PRESET_SUPABASE.username || 'my-can',
      pin: PRESET_SUPABASE.pin || '888888',
      autoSync: PRESET_SUPABASE.autoSync !== false,
      lastSyncAt: null
    };
  }

  function loadConfig() {
    const defaults = getDefaultConfig();
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        endpoint: normalizeEndpoint(parsed.endpoint || defaults.endpoint),
        anonKey: String(parsed.anonKey || defaults.anonKey || '').trim(),
        username: String(parsed.username || defaults.username || 'my-can').trim(),
        pin: String(parsed.pin || defaults.pin || '888888').trim(),
        autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : defaults.autoSync,
        lastSyncAt: parsed.lastSyncAt || null
      };
    } catch (_) {
      return defaults;
    }
  }

  function saveConfig(cfg) {
    const normalized = {
      endpoint: normalizeEndpoint(cfg.endpoint),
      anonKey: String(cfg.anonKey || '').trim(),
      username: String(cfg.username || 'my-can').trim(),
      pin: String(cfg.pin || '888888').trim(),
      autoSync: cfg.autoSync !== false,
      lastSyncAt: cfg.lastSyncAt || null
    };
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(normalized));
    } catch (_) {}
    return normalized;
  }

  /** 智能识别粘贴内容中的 Supabase URL / Project Ref / Anon Key */
  function parseSmartPaste(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return { endpoint: '', anonKey: '', username: '', pin: '', matchedCount: 0 };

    let endpoint = '';
    let anonKey = '';
    let username = '';
    let pin = '';

    // 1. 识别 URL
    const urlMatch = text.match(/https?:\/\/[a-z0-9-]+\.supabase\.co\b[^\s'"`]*/i);
    if (urlMatch) {
      endpoint = normalizeEndpoint(urlMatch[0]);
    } else {
      const bareHost = text.match(/\b[a-z0-9-]{8,}\.supabase\.co\b/i);
      if (bareHost) {
        endpoint = normalizeEndpoint(bareHost[0]);
      } else if (/^[a-z0-9]{16,24}$/i.test(text)) {
        endpoint = normalizeEndpoint(text);
      }
    }

    // 2. 识别 Anon Key (sb_publishable_... 或 JWT eyJ...)
    const pubKeyMatch = text.match(/sb_publishable_[A-Za-z0-9._-]{16,}/);
    const jwtMatch = text.match(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/);
    if (pubKeyMatch) {
      anonKey = pubKeyMatch[0];
    } else if (jwtMatch) {
      anonKey = jwtMatch[0];
    }

    // 3. 兼容直接粘贴个人初始化链接 (#init=... 或 ?init=...) 与换机链接 (#sync=...)
    let initPreset = null;
    const initHashMatch = text.match(/[#?]init=([^\s'"`]+)/);
    if (initHashMatch) {
      const parsedInit = parseInitToken(decodeURIComponent(initHashMatch[1]));
      if (parsedInit) {
        initPreset = parsedInit;
        if (parsedInit.sync) {
          endpoint = parsedInit.sync.endpoint || endpoint;
          anonKey = parsedInit.sync.anonKey || anonKey;
          username = parsedInit.sync.username || username;
          pin = parsedInit.sync.pin || pin;
        }
      }
    } else {
      const syncHashMatch = text.match(/#sync=([A-Za-z0-9_-]+)/);
      if (syncHashMatch) {
        const decoded = decodeSyncPayload(syncHashMatch[1]);
        if (decoded) {
          endpoint = decoded.endpoint || endpoint;
          anonKey = decoded.anonKey || anonKey;
          username = decoded.username || username;
          pin = decoded.pin || pin;
        }
      }
    }

    let matchedCount = 0;
    if (endpoint) matchedCount++;
    if (anonKey) matchedCount++;
    if (username) matchedCount++;
    if (pin) matchedCount++;
    if (initPreset && !matchedCount) matchedCount = 1;

    return { endpoint, anonKey, username, pin, initPreset, matchedCount };
  }

  function encodeSyncPayload(cfg) {
    const c = cfg || loadConfig();
    const compact = JSON.stringify({
      e: normalizeEndpoint(c.endpoint),
      k: String(c.anonKey || '').trim(),
      u: String(c.username || 'my-can').trim(),
      p: String(c.pin || '888888').trim()
    });
    const bytes = new TextEncoder().encode(compact);
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeSyncPayload(b64Url) {
    try {
      let b64 = String(b64Url || '').replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      if (!obj || !obj.e || !obj.k) return null;
      return {
        endpoint: normalizeEndpoint(obj.e),
        anonKey: String(obj.k).trim(),
        username: String(obj.u || 'my-can').trim(),
        pin: String(obj.p || '888888').trim()
      };
    } catch (_) {
      return null;
    }
  }

  function encodeBase64UrlJson(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeBase64UrlJson(b64Url) {
    try {
      let b64 = String(b64Url || '').replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (_) {
      return null;
    }
  }

  function getBaseAppUrl() {
    if (global.location && global.location.protocol && global.location.protocol.startsWith('http')) {
      return `${global.location.origin}${global.location.pathname}`;
    }
    return '';
  }

  /** 生成换机直连链接（在新设备打开即可自动导入全部 4 项配置并同步） */
  function buildQuickConnectUrl(cfgOverride) {
    const c = cfgOverride ? saveConfig(cfgOverride) : loadConfig();
    if (!isConfigured(c)) {
      throw new Error('请先填写 Supabase 地址和 Anon Key');
    }
    const token = encodeSyncPayload(c);
    return `${getBaseAppUrl()}#sync=${token}`;
  }

  /**
   * 生成本人专属初始化链接 (#init=...)：
   * 打包 Supabase 云同步配置 + 个人预设任务/心愿/里程碑 + 默认主题
   * 使用 Hash (#) 传递，绝不发送到服务器，导入后自动从地址栏清除
   */
  function buildPersonalInitUrl({ cloudCfg, theme, tasks, rewards, milestones, fresh = true, force = false } = {}) {
    const c = cloudCfg ? saveConfig(cloudCfg) : loadConfig();
    const payload = { v: 1 };

    if (c && c.endpoint && c.anonKey) {
      payload.s = {
        e: normalizeEndpoint(c.endpoint),
        k: String(c.anonKey).trim(),
        u: String(c.username || 'my-can').trim(),
        p: String(c.pin || '888888').trim()
      };
    }
    if (theme) payload.t = theme;
    if (fresh) payload.f = 1;
    if (force) payload.force = 1;

    if (Array.isArray(tasks)) {
      payload.tk = tasks.map((t) => [
        t.title,
        Number(t['base-score']) || 10,
        t.icon || 'bolt',
        t['is-quick'] ? 1 : 0,
        Number(t['step-amount']) || 1,
        t.unit || '次',
        t['allow-custom-qty'] ? 1 : 0
      ]);
    }
    if (Array.isArray(rewards)) {
      payload.rw = rewards.map((r) => [r.title, Number(r['base-cost']) || 60, r.icon || 'gift']);
    }
    if (Array.isArray(milestones)) {
      payload.ms = milestones.map((m) => [
        m.title,
        Number(m['target-value']) || 100,
        m.unit || '次',
        m.icon || 'trophy',
        m.subtitle || '',
        Number(m['step-amount']) || 1
      ]);
    }

    const token = encodeBase64UrlJson(payload);
    return `${getBaseAppUrl()}#init=${token}`;
  }

  /** 解析 #init=... 或 ?init=...（同时支持 Base64URL 打包格式 & 手写 key=val&... 参数） */
  function parseInitToken(rawToken) {
    const token = String(rawToken || '').trim();
    if (!token) return null;

    const obj = decodeBase64UrlJson(token);
    if (obj && typeof obj === 'object') {
      const sync =
        obj.s && obj.s.e && obj.s.k
          ? {
              endpoint: normalizeEndpoint(obj.s.e),
              anonKey: String(obj.s.k).trim(),
              username: String(obj.s.u || 'my-can').trim(),
              pin: String(obj.s.p || '888888').trim()
            }
          : null;
      return {
        sync,
        presetName: obj.preset || null,
        theme: obj.t || obj.theme || null,
        tasks: Array.isArray(obj.tk) ? obj.tk : Array.isArray(obj.tasks) ? obj.tasks : null,
        rewards: Array.isArray(obj.rw) ? obj.rw : Array.isArray(obj.rewards) ? obj.rewards : null,
        milestones: Array.isArray(obj.ms) ? obj.ms : Array.isArray(obj.milestones) ? obj.milestones : null,
        fresh: Boolean(obj.f || obj.fresh),
        force: Boolean(obj.force)
      };
    }

    if (token.includes('=')) {
      const params = new URLSearchParams(token);
      const e = params.get('e') || params.get('endpoint') || params.get('url');
      const k = params.get('k') || params.get('key') || params.get('anonKey');
      const u = params.get('u') || params.get('user') || 'my-can';
      const p = params.get('p') || params.get('pin') || '888888';
      const theme = params.get('theme') || params.get('t') || null;
      const presetName = params.get('preset') || null;
      const fresh = params.get('fresh') === '1' || params.get('fresh') === 'true';
      const force = params.get('force') === '1' || params.get('force') === 'true';
      const sync = e && k ? { endpoint: normalizeEndpoint(e), anonKey: String(k).trim(), username: u, pin: p } : null;
      if (sync || theme || fresh || presetName) {
        return { sync, presetName, theme, tasks: null, rewards: null, milestones: null, fresh, force };
      }
    }

    return null;
  }

  /** 启动时检测 URL 是否带有 #init= / ?init= / #sync= 直连配置，自动导入并清理地址栏 */
  function tryImportFromUrlHash() {
    try {
      const hash = (global.location && global.location.hash) || '';
      const search = (global.location && global.location.search) || '';

      let initRaw = null;
      const hashInitMatch = hash.match(/^#init=(.+)$/);
      if (hashInitMatch) {
        initRaw = decodeURIComponent(hashInitMatch[1]);
      } else if (search) {
        const sp = new URLSearchParams(search);
        if (sp.has('init')) {
          initRaw = sp.get('init');
        } else if (sp.has('e') && sp.has('k')) {
          initRaw = search.replace(/^\?/, '');
        }
      }

      if (initRaw) {
        const parsed = parseInitToken(initRaw);
        if (parsed) {
          let saved = null;
          if (parsed.sync) {
            saved = saveConfig({
              endpoint: parsed.sync.endpoint,
              anonKey: parsed.sync.anonKey,
              username: parsed.sync.username,
              pin: parsed.sync.pin,
              autoSync: true,
              lastSyncAt: null
            });
          }
          if (global.history && global.history.replaceState) {
            global.history.replaceState(null, '', global.location.pathname);
          }
          return {
            imported: true,
            mode: 'init',
            config: saved,
            preset: parsed
          };
        }
      }

      const match = hash.match(/^#sync=([A-Za-z0-9_-]+)$/);
      if (!match) return { imported: false };
      const decoded = decodeSyncPayload(match[1]);
      if (!decoded) return { imported: false };
      const saved = saveConfig({
        endpoint: decoded.endpoint,
        anonKey: decoded.anonKey,
        username: decoded.username,
        pin: decoded.pin,
        autoSync: true,
        lastSyncAt: null
      });
      if (global.history && global.history.replaceState) {
        global.history.replaceState(null, '', global.location.pathname + global.location.search);
      }
      return { imported: true, mode: 'sync', config: saved };
    } catch (_) {
      return { imported: false };
    }
  }

  async function deriveSyncKey(username, pin) {
    const normalized = `${String(username || '').trim().toLowerCase()}::${String(pin || '').trim()}`;
    if (global.crypto && global.crypto.subtle) {
      const data = new TextEncoder().encode(normalized);
      const hashBuf = await global.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    let h = 2166136261;
    for (let i = 0; i < normalized.length; i++) {
      h ^= normalized.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'local-' + (h >>> 0).toString(16);
  }

  function isConfigured(cfg) {
    const c = cfg || loadConfig();
    return Boolean(c.endpoint && c.anonKey && c.username && c.pin);
  }

  function buildHeaders(anonKey, extra) {
    return Object.assign(
      {
        'Content-Type': 'application/json',
        apikey: anonKey.trim(),
        Authorization: `Bearer ${anonKey.trim()}`
      },
      extra || {}
    );
  }

  /** 一键测试连接（检测地址、Key 与建表状态） */
  async function testConnection(cfgOverride) {
    const cfg = cfgOverride ? Object.assign({}, loadConfig(), cfgOverride) : loadConfig();
    const endpoint = normalizeEndpoint(cfg.endpoint);
    const anonKey = String(cfg.anonKey || '').trim();
    if (!endpoint || !anonKey) {
      return { ok: false, message: '请先填写 Project URL（或 Project Ref）和 Anon Key' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, message: '当前处于离线状态，无法测试连接' };
    }
    try {
      const rpcRes = await fetch(`${endpoint}/rest/v1/rpc/get_energy_vault`, {
        method: 'POST',
        headers: buildHeaders(anonKey),
        body: JSON.stringify({ p_sync_key: '__connection_probe__' })
      });
      if (rpcRes.ok) {
        return { ok: true, mode: 'rpc', message: '连接成功！RLS 安全同步通道已就绪' };
      }
      if (rpcRes.status === 401 || rpcRes.status === 403) {
        return { ok: false, message: 'Anon Key 无效或权限受限，请核对是否复制完整' };
      }
      if (rpcRes.status === 404) {
        const restRes = await fetch(`${endpoint}/rest/v1/energy_can_vault?select=sync_key&limit=1`, {
          method: 'GET',
          headers: buildHeaders(anonKey)
        });
        if (restRes.ok) {
          return { ok: true, mode: 'rest', message: '连接成功（基础表模式已就绪）' };
        }
        if (restRes.status === 401 || restRes.status === 403) {
          return { ok: false, message: 'Anon Key 无效或 RLS 策略未放行，建议运行「建表 SQL」' };
        }
        return {
          ok: false,
          needSql: true,
          message: '地址和 Key 正确，但尚未建表！点「复制建表 SQL」到 Supabase SQL Editor 运行即可'
        };
      }
      return { ok: false, message: `连接返回异常状态 (${rpcRes.status})，请检查配置` };
    } catch (_) {
      return { ok: false, message: '无法访问该地址，请检查 Project URL 或网络连接' };
    }
  }

  /** 上传当前快照到 Supabase（优先安全 RPC，自动兼容基础表接口） */
  async function pushSnapshot(payloadObj) {
    const cfg = loadConfig();
    if (!isConfigured(cfg)) {
      throw new Error('请先填写 Supabase 地址和 Anon Key');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      throw new Error('当前处于离线状态，联网后会自动同步');
    }

    setStatus('syncing');
    try {
      const syncKey = await deriveSyncKey(cfg.username, cfg.pin);
      const endpoint = normalizeEndpoint(cfg.endpoint);
      const updatedIso = new Date().toISOString();

      let res = await fetch(`${endpoint}/rest/v1/rpc/upsert_energy_vault`, {
        method: 'POST',
        headers: buildHeaders(cfg.anonKey),
        body: JSON.stringify({
          p_sync_key: syncKey,
          p_username: cfg.username.trim(),
          p_payload: payloadObj
        })
      });

      if (res.status === 404) {
        res = await fetch(`${endpoint}/rest/v1/energy_can_vault?on_conflict=sync_key`, {
          method: 'POST',
          headers: buildHeaders(cfg.anonKey, {
            Prefer: 'resolution=merge-duplicates,return=minimal'
          }),
          body: JSON.stringify({
            sync_key: syncKey,
            username: cfg.username.trim(),
            payload: payloadObj,
            updated_at: updatedIso
          })
        });
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        setStatus('error');
        throw new Error(`云端上传失败 (${res.status}) ${errText.slice(0, 80)}`);
      }

      cfg.lastSyncAt = Date.now();
      saveConfig(cfg);
      setStatus('synced');
      return cfg.lastSyncAt;
    } catch (err) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatus('offline');
      } else if (currentStatus !== 'error') {
        setStatus('error');
      }
      throw err;
    }
  }

  /** 从云端拉取最新快照 */
  async function pullSnapshot() {
    const cfg = loadConfig();
    if (!isConfigured(cfg)) {
      throw new Error('请先填写 Supabase 地址和 Anon Key');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      throw new Error('当前处于离线状态，无法拉取云端数据');
    }

    setStatus('syncing');
    try {
      const syncKey = await deriveSyncKey(cfg.username, cfg.pin);
      const endpoint = normalizeEndpoint(cfg.endpoint);

      let res = await fetch(`${endpoint}/rest/v1/rpc/get_energy_vault`, {
        method: 'POST',
        headers: buildHeaders(cfg.anonKey),
        body: JSON.stringify({ p_sync_key: syncKey })
      });

      if (res.status === 404) {
        res = await fetch(
          `${endpoint}/rest/v1/energy_can_vault?sync_key=eq.${encodeURIComponent(syncKey)}&select=payload,updated_at`,
          {
            method: 'GET',
            headers: buildHeaders(cfg.anonKey)
          }
        );
      }

      if (!res.ok) {
        setStatus('error');
        throw new Error(`云端拉取失败 (${res.status})`);
      }

      const data = await res.json();
      const row = Array.isArray(data) ? data[0] : data;
      if (!row || !row.payload) {
        setStatus('idle');
        throw new Error('云端暂未找到该账号的备份，请先点击「上传到云端」');
      }

      cfg.lastSyncAt = Date.now();
      saveConfig(cfg);
      setStatus('synced');
      return row;
    } catch (err) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatus('offline');
      } else if (currentStatus !== 'error') {
        setStatus('error');
      }
      throw err;
    }
  }

  /** 启动或切回前台时静默检查云端是否有更新版本 */
  async function checkAndPullNewer(localUpdatedAt) {
    const cfg = loadConfig();
    if (!cfg.autoSync || !isConfigured(cfg)) return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      return null;
    }
    try {
      const row = await pullSnapshot();
      const cloudTs = row.updated_at ? Date.parse(row.updated_at) : 0;
      if (cloudTs && cloudTs > (Number(localUpdatedAt) || 0) + 1500) {
        return { payload: row.payload, updatedAt: cloudTs };
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  global.EnergyCan = global.EnergyCan || {};
  global.EnergyCan.CloudSync = {
    INIT_SQL,
    PRESET_SUPABASE,
    loadConfig,
    saveConfig,
    normalizeEndpoint,
    parseSmartPaste,
    buildQuickConnectUrl,
    buildPersonalInitUrl,
    parseInitToken,
    tryImportFromUrlHash,
    testConnection,
    isConfigured,
    deriveSyncKey,
    pushSnapshot,
    pullSnapshot,
    checkAndPullNewer,
    getStatus,
    subscribeStatus
  };
})(window);
