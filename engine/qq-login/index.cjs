'use strict'

/**
 * 内置 QQ 扫码取码 / 快登续码（取码即退）。
 *
 * 依赖本机 NapCat 运行时目录（默认自动探测 D:\NapCat-Add / D:\NapCat，
 * 或通过环境变量 TCI_NAPCAT_DIR 指定）。授权服务与 NapCat 插件已随插件内置在
 * engine/qq-login/auth 下，按需临时启动，登录拿到农场 code 后立即结束。
 */

const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { spawn, spawnSync } = require('node:child_process')

const APP_ID = String(process.env.TCI_FARM_APP_ID || '1112386029')
const AUTH_DIR = path.join(__dirname, 'auth')
const PLUGIN_SRC = path.join(AUTH_DIR, 'napcat-openauth-plugin')
const ROOT = path.resolve(__dirname, '..', '..')

const G = globalThis.__tciFarmQqLogin || (globalThis.__tciFarmQqLogin = {
  napcatProc: null,
  napcatOwned: false,
  napcatDir: '',
  authChildren: [],
  authPort: 0,
  bridgePort: 0,
  secret: '',
  currentTaskId: '',
  logs: [],
})

const sleep = ms => new Promise(r => setTimeout(r, ms))
const trimSlash = s => String(s || '').replace(/\/+$/, '')

function log(msg) {
  const line = `[qq-login] ${msg}`
  G.logs.push(line)
  if (G.logs.length > 120) G.logs.shift()
  try { console.log(line) } catch { /* ignore */ }
}

function logs() {
  return G.logs.slice(-40)
}

function exists(p) {
  try { fs.accessSync(p); return true } catch { return false }
}

function readJson(p, fallback = null) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return fallback }
}

function writeJson(p, value) {
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, JSON.stringify(value, null, 2), 'utf8')
}

function resolveNapcatDir() {
  const candidates = [
    process.env.TCI_NAPCAT_DIR,
    process.env.TCI_NAPCAT_ADD_DIR,
    path.join(ROOT, 'runtime', 'napcat-add'),
    path.join(ROOT, 'runtime', 'napcat'),
    'D:\\NapCat-Add',
    'D:\\NapCat',
    'C:\\NapCat-Add',
    'C:\\NapCat',
  ].filter(Boolean)
  for (const raw of candidates) {
    const dir = path.resolve(String(raw))
    if (exists(path.join(dir, 'index.js')) && exists(path.join(dir, 'napcat', 'napcat.mjs'))) return dir
  }
  return ''
}

function isPortOpen(port, host = '127.0.0.1', timeoutMs = 800) {
  return new Promise(resolve => {
    const sock = net.connect({ port: Number(port), host })
    let done = false
    const finish = ok => {
      if (done) return
      done = true
      try { sock.destroy() } catch { /* ignore */ }
      resolve(ok)
    }
    sock.setTimeout(timeoutMs, () => finish(false))
    sock.once('connect', () => finish(true))
    sock.once('error', () => finish(false))
  })
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port
      srv.close(() => resolve(port))
    })
  })
}

async function waitPort(port, timeoutMs, proc, label = '端口') {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await isPortOpen(port)) return true
    if (proc && proc.exitCode !== null) throw new Error(`${label} 进程提前退出（code ${proc.exitCode}）${tailHint()}`)
    await sleep(600)
  }
  throw new Error(`${label} 启动超时（${Math.round(timeoutMs / 1000)}s）${tailHint()}`)
}

function tailHint() {
  const tail = G.logs.slice(-3).map(x => String(x).replace(/^\[qq-login\]\s*/, '')).join(' | ')
  return tail ? `：${tail.slice(0, 220)}` : ''
}

function childLogs(proc, tag) {
  if (!proc) return
  const push = buf => {
    const text = String(buf || '').trim()
    if (!text) return
    for (const line of text.split(/\r?\n/).slice(-6)) {
      if (line.trim()) log(`${tag}: ${line.trim().slice(0, 260)}`)
    }
  }
  try { proc.stdout && proc.stdout.on('data', push) } catch { /* ignore */ }
  try { proc.stderr && proc.stderr.on('data', push) } catch { /* ignore */ }
}

function killTree(child) {
  if (!child || !child.pid) return
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    } else {
      try { process.kill(-child.pid, 'SIGTERM') } catch { child.kill('SIGTERM') }
    }
  } catch { /* ignore */ }
}

function prepareRuntime() {
  const napcatDir = resolveNapcatDir()
  if (!napcatDir) {
    throw new Error('未找到 NapCat 运行时：请把 NapCat（含 index.js 与 napcat/napcat.mjs）放到插件 runtime/napcat-add 目录，或设置环境变量 TCI_NAPCAT_DIR')
  }
  G.napcatDir = napcatDir
  const napcatRoot = path.join(napcatDir, 'napcat')
  const configDir = path.join(napcatRoot, 'config')

  // 1) 安装/更新内置 NapCat 授权插件
  const pluginDst = path.join(napcatRoot, 'plugins', 'qq-miniapp-openauth')
  fs.mkdirSync(pluginDst, { recursive: true })
  for (const file of ['index.mjs', 'package.json']) {
    const src = path.join(PLUGIN_SRC, file)
    const dst = path.join(pluginDst, file)
    let same = false
    try { same = fs.readFileSync(src).equals(fs.readFileSync(dst)) } catch { same = false }
    if (!same) fs.copyFileSync(src, dst)
  }
  const pluginsJsonPath = path.join(configDir, 'plugins.json')
  const pluginsJson = readJson(pluginsJsonPath, {}) || {}
  if (pluginsJson['qq-miniapp-openauth'] !== true) {
    pluginsJson['qq-miniapp-openauth'] = true
    writeJson(pluginsJsonPath, pluginsJson)
  }
  const pluginCfgPath = path.join(configDir, 'plugins', 'qq-miniapp-openauth', 'config.json')
  let pluginCfg = readJson(pluginCfgPath, null)
  if (!pluginCfg || !String(pluginCfg.token || '').trim()) {
    pluginCfg = { token: require('node:crypto').randomBytes(24).toString('base64') }
    writeJson(pluginCfgPath, pluginCfg)
  }
  const pluginToken = String(pluginCfg.token).trim()

  // 2) WebUI 端口与 token（沿用现有配置，缺少时补默认值）
  const webuiPath = path.join(configDir, 'webui.json')
  const webui = readJson(webuiPath, null) || {}
  const webuiPort = Number(webui.port) || 6098
  let webuiToken = String(webui.token || '').trim()
  if (!webuiToken) {
    webuiToken = require('node:crypto').randomBytes(8).toString('hex')
    webui.port = webuiPort
    webui.host = webui.host || '127.0.0.1'
    webui.token = webuiToken
    writeJson(webuiPath, webui)
  }

  // 3) OneBot HTTP 配置（默认配置 + 各账号配置保持 3001 / farmtoken2026）
  const onebotPath = path.join(configDir, 'onebot11.json')
  const ensureOnebot = (file, preferPort) => {
    let cfg = readJson(file, null)
    if (!cfg || typeof cfg !== 'object') {
      cfg = {
        network: {
          httpServers: [{
            name: 'farm-add', enable: true, host: '127.0.0.1', port: preferPort,
            messagePostFormat: 'array', enableForcePushEvent: true, reportSelfMessage: false,
            token: 'farmtoken2026', debug: false, heartInterval: 30000,
          }],
          httpSseServers: [], httpClients: [], websocketServers: [], websocketClients: [], plugins: [],
        },
        musicSignUrl: '', enableLocalFile2Url: false, parseMultMsg: false,
        imageDownloadProxy: '', timeout: { baseTimeout: 10000, uploadSpeedKBps: 256, downloadSpeedKBps: 256, maxTimeout: 1800000 },
      }
      writeJson(file, cfg)
    }
    cfg.network = cfg.network || {}
    cfg.network.httpServers = Array.isArray(cfg.network.httpServers) ? cfg.network.httpServers : []
    let srv = cfg.network.httpServers.find(x => x && x.enable !== false && Number(x.port))
    if (!srv) {
      srv = {
        name: 'farm-add', enable: true, host: '127.0.0.1', port: preferPort,
        messagePostFormat: 'array', enableForcePushEvent: true, reportSelfMessage: false,
        token: 'farmtoken2026', debug: false, heartInterval: 30000,
      }
      cfg.network.httpServers.push(srv)
      writeJson(file, cfg)
    }
    return { port: Number(srv.port) || preferPort, token: String(srv.token || '') }
  }
  const defaultOnebot = ensureOnebot(onebotPath, 3001)
  // 修一下各账号已存在的 onebot 配置（只补缺失的服务，不改用户已有设置）
  try {
    for (const name of fs.readdirSync(configDir)) {
      if (/^onebot11_\d+\.json$/.test(name)) ensureOnebot(path.join(configDir, name), defaultOnebot.port)
    }
  } catch { /* ignore */ }

  return {
    napcatDir,
    napcatRoot,
    entry: path.join(napcatDir, 'index.js'),
    nodeExe: exists(path.join(napcatDir, 'node.exe')) ? path.join(napcatDir, 'node.exe') : process.execPath,
    webuiPort,
    webuiToken,
    webuiPath,
    qrPath: path.join(napcatRoot, 'cache', 'qrcode.png'),
    pluginToken,
    onebotPort: defaultOnebot.port,
    onebotToken: defaultOnebot.token,
  }
}

function spawnNapcat(cfg, extraArgs = []) {
  const env = { ...process.env }
  const child = spawn(cfg.nodeExe, [cfg.entry, ...extraArgs], {
    cwd: cfg.napcatDir,
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  G.napcatProc = child
  G.napcatOwned = true
  childLogs(child, 'napcat')
  child.on('exit', code => {
    log(`NapCat 退出（code ${code}）`)
    if (G.napcatProc === child) {
      G.napcatProc = null
      G.napcatOwned = false
    }
  })
  child.on('error', err => log('NapCat 进程错误：' + err.message))
  return child
}

async function ensureNapcat(cfg, extraArgs = []) {
  if (G.napcatProc && G.napcatProc.exitCode === null) return { owned: true, proc: G.napcatProc }
  if (await isPortOpen(cfg.webuiPort)) {
    // 已有外部 NapCat 在跑：直接复用，结束时不会去杀它
    const code = await isPortOpen(cfg.onebotPort) ? 'OneBot 已就绪' : '使用现有 NapCat'
    log(`检测到已有 NapCat WebUI（${cfg.webuiPort}），复用现有实例（${code}）`)
    return { owned: false, proc: null }
  }
  log(`启动 NapCat 临时实例（port=${cfg.webuiPort}）${extraArgs.length ? ' ' + extraArgs.join(' ') : ''}`)
  const proc = spawnNapcat(cfg, extraArgs)
  await waitPort(cfg.webuiPort, 75000, proc, 'NapCat WebUI')
  return { owned: true, proc }
}

async function startAuth(cfg) {
  if (G.authChildren.length && G.authPort && await isPortOpen(G.authPort)) return
  const apiPort = await freePort()
  const bridgePort = await freePort()
  const secret = require('node:crypto').randomBytes(18).toString('hex')
  const env = {
    ...process.env,
    PORT: String(apiPort),
    HOST: '127.0.0.1',
    BRIDGE_HOST: '127.0.0.1',
    BRIDGE_PORT: String(bridgePort),
    BRIDGE_URL: `http://127.0.0.1:${bridgePort}`,
    BRIDGE_TOKEN: '',
    BRIDGE_TASK_TTL_MS: '600000',
    BRIDGE_MINIAPP_START_PATH: '/api/miniapp/login/start',
    BRIDGE_MINIAPP_STATUS_PATH: '/api/miniapp/login/status',
    BRIDGE_MINIAPP_CANCEL_PATH: '/api/miniapp/login/cancel',
    BRIDGE_LOGOUT_PATH: '/api/qq/logout',
    WORKFLOW_TTL_MS: '600000',
    TASK_TTL_MS: '600000',
    API_SIGNING_SECRET: secret,
    CORS_ORIGIN: 'same-origin',
    NAPCAT_API_URL: `http://127.0.0.1:${cfg.onebotPort}`,
    NAPCAT_TOKEN: cfg.onebotToken,
    NAPCAT_WEBUI_API_URL: `http://127.0.0.1:${cfg.webuiPort}/api`,
    NAPCAT_WEBUI_TOKEN: cfg.webuiToken,
    NAPCAT_WEBUI_CREDENTIAL: '',
    NAPCAT_WEBUI_CONFIG: cfg.webuiPath,
    NAPCAT_QR_IMAGE_PATH: cfg.qrPath,
    NAPCAT_OPEN_AUTH_PLUGIN_URL: `http://127.0.0.1:${cfg.webuiPort}/plugin/qq-miniapp-openauth/api`,
    NAPCAT_OPEN_AUTH_PLUGIN_TOKEN: cfg.pluginToken,
    NAPCAT_OPEN_AUTH_TIMEOUT_MS: '45000',
    MINIAPP_SECRETS: '{}',
  }
  const spawnAuth = (file, tag) => {
    const child = spawn(process.execPath, [path.join(AUTH_DIR, file)], {
      cwd: AUTH_DIR, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    })
    childLogs(child, tag)
    child.on('error', err => log(`${tag} 错误：${err.message}`))
    child.on('exit', code => log(`${tag} 退出（code ${code}）`))
    return child
  }
  const bridge = spawnAuth('bridge.js', 'auth-bridge')
  const server = spawnAuth('server.js', 'auth-server')
  G.authChildren = [bridge, server]
  G.authPort = apiPort
  G.bridgePort = bridgePort
  G.secret = secret
  await waitPort(bridgePort, 15000, bridge, '授权桥接')
  await waitPort(apiPort, 15000, server, '授权服务')
  await sleep(400)
  log(`授权服务已就绪（api=${apiPort} bridge=${bridgePort}）`)
}

async function authCall(apiPath, body, timeoutMs = 25000) {
  if (!G.authPort || !G.secret) throw new Error('授权服务未启动')
  const res = await fetch(`http://127.0.0.1:${G.authPort}${apiPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Signature': G.secret },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const text = await res.text()
  let data
  try { data = JSON.parse(text) } catch { throw new Error(`授权服务返回异常（HTTP ${res.status}）：${text.slice(0, 160)}`) }
  return data
}

async function onebotLoginInfo(cfg, timeoutMs = 8000) {
  const res = await fetch(`http://127.0.0.1:${cfg.onebotPort}/get_login_info`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cfg.onebotToken ? { Authorization: `Bearer ${cfg.onebotToken}` } : {}) },
    body: '{}',
    signal: AbortSignal.timeout(timeoutMs),
  })
  const data = await res.json()
  if (!data || data.retcode !== 0 || !data.data || !data.data.user_id) {
    throw new Error('OneBot 查询登录信息失败：' + JSON.stringify(data).slice(0, 140))
  }
  return { uin: String(data.data.user_id), nickname: String(data.data.nickname || data.data.user_id) }
}

async function fetchBridgeCode(cfg, timeoutMs = 90000) {
  const base = `http://127.0.0.1:${G.bridgePort}`
  const startRes = await fetch(base + '/api/miniapp/login/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ appId: APP_ID }),
    signal: AbortSignal.timeout(20000),
  })
  const start = await startRes.json().catch(() => ({}))
  if (!start || start.ok !== true || !start.taskId) throw new Error(start && start.error ? start.error : 'bridge 未返回取码任务')
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await sleep(1500)
    const st = await fetch(`${base}/api/miniapp/login/status/${encodeURIComponent(start.taskId)}`, {
      signal: AbortSignal.timeout(15000),
    }).then(r => r.json()).catch(() => ({}))
    if (st && st.status === 'success' && st.code) {
      return { code: st.code, uin: String(st.uin || ''), nickname: String(st.nickname || '') }
    }
    if (st && ['failed', 'expired', 'cancelled'].includes(st.status)) {
      throw new Error(st.error || `取码任务${st.status}`)
    }
  }
  throw new Error('直连取码超时')
}

function normalizeStatus(t) {
  const s = String((t && t.status) || '').toLowerCase()
  if (['pending', 'waiting', 'waiting_scan', 'wait_for_scan'].includes(s)) return 'waiting'
  if (s === 'scanned') return 'scanned'
  if (['success', 'confirmed', 'authorized'].includes(s)) return 'success'
  if (s === 'expired') return 'expired'
  if (s === 'cancelled' || s === 'canceled') return 'cancelled'
  if (s === 'failed') return 'failed'
  return s || 'waiting'
}

function taskUser(t) {
  const u = (t && (t.user || t.userInfo)) || {}
  return {
    uin: String((t && (t.uin ?? u.user_id ?? u.uin ?? u.qq ?? u.id)) || '').trim(),
    nickname: String((t && (t.nickname ?? u.nickname ?? u.nick ?? u.nickName)) || '').trim(),
  }
}

function stopTemp() {
  for (const child of G.authChildren) killTree(child)
  G.authChildren = []
  G.authPort = 0
  G.bridgePort = 0
  G.secret = ''
  if (G.napcatOwned && G.napcatProc) {
    log('停止临时 NapCat（取码即退）')
    killTree(G.napcatProc)
  }
  if (G.napcatOwned) {
    G.napcatProc = null
    G.napcatOwned = false
  }
  G.currentTaskId = ''
}

async function waitNapcatStopped(cfg, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!(await isPortOpen(cfg.webuiPort, '127.0.0.1', 400))) return true
    await sleep(300)
  }
  return false
}

/**
 * 发起 QQ 扫码登录（临时 NapCat，取到 code 后停止）。
 * 返回 { taskId, status, qrBase64, qrUrl, uin, nickname }
 */
async function startQrLogin() {
  stopTemp()
  const cfg = prepareRuntime()
  await ensureNapcat(cfg, [])
  await startAuth(cfg)
  let r
  try {
    r = await authCall('/api/qq/login/qrcode', {})
  } catch (err) {
    stopTemp()
    throw err
  }
  if (!r || r.ok !== true) {
    const code = r && (r.code || r.error) ? (r.code || r.error) : '未知错误'
    stopTemp()
    throw new Error('取码服务拒绝：' + code)
  }
  const task = r.task || {}
  if (!task.id) {
    stopTemp()
    throw new Error('取码服务未返回登录任务')
  }
  G.currentTaskId = String(task.id)
  const info = taskUser(task)
  let b64 = String(task.qrImage || task.qrBase64 || task.qr || '')
  const m = /^data:[^,]+;base64,/.exec(b64)
  if (m) b64 = b64.slice(m[0].length)
  return {
    taskId: String(task.id),
    status: normalizeStatus(task),
    qrBase64: b64,
    qrUrl: String(task.qrUrl || ''),
    uin: info.uin,
    nickname: info.nickname,
  }
}

async function pollQrLogin(taskId) {
  if (!taskId) throw new Error('缺少扫码任务 ID')
  const r = await authCall('/api/qq/login/status', { taskId })
  if (!r || r.ok !== true) {
    const code = r && (r.code || r.error) ? (r.code || r.error) : '未知错误'
    if (/TASK_EXPIRED|过期/i.test(code)) return { status: 'expired' }
    throw new Error('查询扫码状态失败：' + code)
  }
  const task = r.task || r
  const info = taskUser(task)
  return {
    status: normalizeStatus(task),
    uin: info.uin,
    nickname: info.nickname,
    error: String(task.error || ''),
  }
}

/**
 * 扫码确认后取农场 code；拿到即停止临时 NapCat 与授权服务。
 * 返回 { code, uin, nickname }
 */
async function completeQrLogin(taskId, cfgArg) {
  const cfg = cfgArg || prepareRuntime()
  try {
    const mini = await authCall('/api/qq/miniapp/code', { taskId, appId: APP_ID }, 30000)
    if (!mini || mini.ok !== true || !mini.code) {
      const code = mini && (mini.code || mini.error) ? (mini.code || mini.error) : '未知错误'
      throw new Error('取码失败：' + code)
    }
    let uin = ''
    let nickname = String(mini.nickname || '').trim()
    try {
      const st = await pollQrLogin(taskId)
      uin = st.uin || ''
      if (!nickname) nickname = st.nickname || ''
    } catch { /* ignore */ }
    if (!uin) {
      try {
        const info = await onebotLoginInfo(cfg, 5000)
        uin = info.uin
        if (!nickname) nickname = info.nickname
      } catch { /* ignore */ }
    }
    return { code: String(mini.code), uin: String(uin || ''), nickname: String(nickname || uin || '') }
  } finally {
    stopTemp()
  }
}

async function cancelQrLogin() {
  stopTemp()
  return { ok: true }
}

/**
 * QQ 快登续码：用 NapCat -q <uin> 快速登录 → bridge 直接取农场 code → 立即停止。
 * 返回 { code, uin, nickname }
 */
async function quickRenew(uin) {
  const u = String(uin || '').trim()
  if (!/^\d{5,12}$/.test(u)) throw new Error('缺少有效的 QQ 号，无法快登续码')
  stopTemp()
  const cfg = prepareRuntime()
  try {
    await ensureNapcat(cfg, ['-q', u])
    await startAuth(cfg)
    // 快登成功后 OneBot HTTP 才可用
    const proc = G.napcatProc
    await waitPort(cfg.onebotPort, 75000, proc, 'NapCat OneBot')
    let info
    try {
      info = await onebotLoginInfo(cfg, 10000)
    } catch (err) {
      throw new Error(`快登失败，请重新扫码并勾选「下次登录无需确认」（${err.message}）`)
    }
    if (String(info.uin) !== u) {
      throw new Error(`快登到了 ${info.nickname || info.uin}（${info.uin}），不是目标 QQ ${u}`)
    }
    const r = await fetchBridgeCode(cfg, 90000)
    if (r.uin && String(r.uin) !== u) {
      throw new Error(`取到的农场 code 属于 ${r.nickname || r.uin}（${r.uin}），不是目标 QQ ${u}`)
    }
    return { code: String(r.code), uin: u, nickname: String(r.nickname || info.nickname || u) }
  } finally {
    stopTemp()
  }
}

function getStatus() {
  const napcatDir = G.napcatDir || resolveNapcatDir()
  return {
    supported: Boolean(napcatDir),
    napcatDir,
    running: Boolean(G.napcatProc && G.napcatProc.exitCode === null),
    taskId: G.currentTaskId || '',
    appId: APP_ID,
  }
}

module.exports = {
  APP_ID,
  resolveNapcatDir,
  startQrLogin,
  pollQrLogin,
  completeQrLogin,
  cancelQrLogin,
  quickRenew,
  stopTemp,
  getStatus,
  logs,
}