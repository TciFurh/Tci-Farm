"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WxLoginService = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const native_protocol_1 = require("./native-protocol");
const device_identity_1 = require("./device-identity");
const ws_keepalive_1 = require("./ws-keepalive");
const QR_CONNECT_URL = 'https://open.weixin.qq.com/connect/qrconnect';
const QR_IMAGE_BASE = 'https://open.weixin.qq.com/connect/qrcode/';
// long.open.weixin.qq.com 已不可达，官方客户端走 lp.open。
const QR_POLL_URL = 'https://lp.open.weixin.qq.com/connect/l/qrconnect';
const CALLBACK_URL = 'https://yybadaccess.3g.qq.com/pc_yyb/pcyyb_oauth';
const LOGIN_BUFFER_URL = 'https://yybadaccess.3g.qq.com/pc_yyb_auth/pcyyb_get_wx_login_buffer_auth';
const REFRESH_TOKEN_URL = 'https://yybadaccess.3g.qq.com/pc_yyb_auth/pcyyb_refresh_token_auth';
const USER_INFO_URL = 'https://yybadaccess.3g.qq.com/pc_yyb/pcyyb_get_user_info';
const OAUTH_APP_ID = 'wxd44977328b36e647';
const USER_AGENT = 'Mozilla/5.0';
/** 官方应用宝客户端 CEF UA：二维码页、轮询与回调都要带，缺了会判设备身份不符。 */
const YYB_CLIENT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0 CefView/1.0 (Windows; en-us) YYBAppClient/5.10.8100.6910 Safari/537.36';
const YYB_QR_REFERER = 'https://pc.yyb.qq.com/';
const WEIXIN_REFERER = 'https://open.weixin.qq.com/';
const SUBSCRIBE_URL = 'wss://yybadaccessuse.3g.qq.com/pcyyb/subscribe';
const LOGIN_BUFFER_ACCESS_KEY = 'wgrdg373hy26ww2';
/** 同一时刻只保留一条 subscribe 长连接：guid 在线期间回调才认账。 */
let activeKeepAlive = null;
function releaseGuidKeepAlive() {
    if (!activeKeepAlive)
        return;
    try {
        activeKeepAlive.close();
    }
    catch { /* ignore */ }
    activeKeepAlive = null;
}
function cookieHeader(cookies) {
    return Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; ');
}
function storeCookies(cookies, headers) {
    const headerValue = headers.get('set-cookie');
    const values = typeof headers.getSetCookie === 'function'
        ? headers.getSetCookie()
        : headerValue ? [headerValue] : [];
    for (const value of values) {
        const pair = value.split(';', 1)[0].trim();
        const separator = pair.indexOf('=');
        if (separator > 0)
            cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
}
async function request(url, cookies, init = {}, timeout = 35_000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        let currentUrl = url;
        let method = init.method || 'GET';
        let body = init.body;
        for (let redirects = 0; redirects <= 5; redirects++) {
            const headers = new Headers(init.headers);
            if (!headers.has('User-Agent'))
                headers.set('User-Agent', USER_AGENT);
            if (cookies.size)
                headers.set('Cookie', cookieHeader(cookies));
            const response = await fetch(currentUrl, { ...init, method, body, headers, redirect: 'manual', signal: controller.signal });
            storeCookies(cookies, response.headers);
            const location = response.headers.get('location');
            if (response.status < 300 || response.status >= 400 || !location) {
                return { status: response.status, body: Buffer.from(await response.arrayBuffer()), headers: response.headers };
            }
            currentUrl = new URL(location, currentUrl).toString();
            if (response.status === 303 || ((response.status === 301 || response.status === 302) && method === 'POST')) {
                method = 'GET';
                body = undefined;
            }
        }
        throw new Error('Too many redirects while contacting WeChat');
    }
    finally {
        clearTimeout(timer);
    }
}
function requiredCookie(cookies, name) {
    const value = cookies.get(name);
    if (!value)
        throw new Error(`WeChat OAuth callback did not provide ${name}`);
    return value;
}
/**
 * Keep the OAuth callback parser as a fallback. The authoritative profile is
 * fetched from pcyyb_get_user_info after the login buffer is issued.
 */
function extractNickname(body) {
    let callbackData;
    try {
        callbackData = JSON.parse(body.toString('utf8'));
    }
    catch {
        return undefined;
    }
    if (!callbackData || typeof callbackData !== 'object')
        return undefined;
    let userInfo = callbackData.user_info;
    if (typeof userInfo === 'string') {
        try {
            userInfo = JSON.parse(userInfo);
        }
        catch {
            return undefined;
        }
    }
    if (!userInfo || typeof userInfo !== 'object')
        return undefined;
    const info = userInfo;
    for (const key of ['nickname', 'nick_name', 'nickName']) {
        const value = info[key];
        if (typeof value === 'string' && value.trim())
            return value.trim();
    }
    return undefined;
}
function extractUserInfoNickname(data) {
    if (!data || typeof data !== 'object')
        return undefined;
    const info = data;
    for (const key of ['nick_name', 'nickname', 'nickName']) {
        const value = info[key];
        if (typeof value === 'string' && value.trim())
            return value.trim();
    }
    // Some responses wrap the profile in user_info; the Go endpoint normally
    // returns nick_name at the top level, but accepting both keeps parsing
    // compatible with deployed response variants.
    let nested = info.user_info;
    if (typeof nested === 'string') {
        try {
            nested = JSON.parse(nested);
        }
        catch {
            nested = undefined;
        }
    }
    return extractUserInfoNickname(nested);
}
async function fetchUserInfo(cookies, openid, accessToken) {
    const timestamp = String(Date.now());
    const nonce = String(node_crypto_1.default.randomInt(0, 10000));
    const requestId = String(node_crypto_1.default.randomInt(1000, 10000));
    const signature = node_crypto_1.default.createHash('md5').update(`${timestamp}${nonce}`).digest('hex');
    const response = await request(USER_INFO_URL, cookies, {
        headers: {
            'Ual-Access-Access-Token': accessToken,
            'Ual-Access-Login-Type': '2',
            'Ual-Access-Openid': openid,
            'Ual-Access-Businessid': 'pc_yyb',
            'Ual-Access-Guid': 'web',
            'Ual-Access-Nonce': nonce,
            'Ual-Access-Requestid': requestId,
            'Ual-Access-Signature': signature,
            'Ual-Access-Timestamp': timestamp,
        },
    });
    if (response.status < 200 || response.status >= 300) {
        throw new Error(`Unable to obtain WeChat user info (HTTP ${response.status})`);
    }
    return JSON.parse(response.body.toString('utf8'));
}
function asRecord(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function pickLoginBuffer(data) {
    return data?.ext_info?.list_s?.login_buffer?.value?.[0]
        || data?.extInfo?.listS?.loginBuffer?.value?.[0] || '';
}
function attachRotatedCredentials(error, refreshToken, accessToken) {
    const next = error instanceof Error ? error : new Error(String(error));
    next.refreshtoken = refreshToken;
    next.accesstoken = accessToken;
    return next;
}
class WxLoginService {
    async createQrSession() {
        const cookies = new Map();
        const identity = (0, device_identity_1.getDeviceIdentity)();
        // 设备身份 Cookie + guid 上线，缺任一项回调都会 403/-107。
        for (const [name, value] of Object.entries((0, device_identity_1.appstoreDeviceCookies)()))
            cookies.set(name, value);
        releaseGuidKeepAlive();
        const keep = (0, ws_keepalive_1.startGuidKeepAlive)(SUBSCRIBE_URL, identity.guid, { intervalMs: 8000 });
        const deadline = Date.now() + 12_000;
        while (Date.now() < deadline && keep.pongs === 0) {
            await new Promise(resolve => setTimeout(resolve, 150));
        }
        if (keep.pongs === 0) {
            keep.close();
            throw new Error('微信设备 GUID 注册失败：subscribe 通道未收到 PONG，请稍后重试');
        }
        activeKeepAlive = keep;
        const params = new URLSearchParams({
            appid: OAUTH_APP_ID,
            redirect_uri: `${CALLBACK_URL}?login_type=WX`,
            response_type: 'code',
            scope: 'snsapi_login,snsapi_runtime_pcsdk',
            // state 必须是本机 guid：网关会与 Cookie 里的 guid 比对，不一致直接拒。
            state: identity.guid,
            fast_login: '1',
            self_redirect: 'true',
        });
        const pageHeaders = { 'User-Agent': YYB_CLIENT_UA, Referer: YYB_QR_REFERER };
        const page = await request(`${QR_CONNECT_URL}?${params}`, cookies, { headers: pageHeaders });
        if (page.status < 200 || page.status >= 300) {
            releaseGuidKeepAlive();
            throw new Error(`Unable to create WeChat QR session (HTTP ${page.status})`);
        }
        const uuid = /\/connect\/qrcode\/([^"'>\s]+)/.exec(page.body.toString('utf8'))?.[1];
        if (!uuid) {
            releaseGuidKeepAlive();
            throw new Error('Unable to parse the WeChat QR session');
        }
        const qr = await request(`${QR_IMAGE_BASE}${encodeURIComponent(uuid)}`, cookies, { headers: pageHeaders });
        if (qr.status < 200 || qr.status >= 300) {
            releaseGuidKeepAlive();
            throw new Error(`Unable to download WeChat QR image (HTTP ${qr.status})`);
        }
        return { session: { cookies, uuid, state: identity.guid }, qr: qr.body };
    }
    async poll(session) {
        if (session.oauthCode)
            return 'authorized';
        const params = new URLSearchParams({ uuid: session.uuid, _: String(Date.now()) });
        const response = await request(`${QR_POLL_URL}?${params}`, session.cookies, {
            headers: { 'User-Agent': YYB_CLIENT_UA, Referer: WEIXIN_REFERER, Accept: '*/*' },
        }, 35_000);
        if (response.status < 200 || response.status >= 300)
            throw new Error(`WeChat QR polling failed (HTTP ${response.status})`);
        const body = response.body.toString('utf8');
        const errcode = /wx_errcode\s*=\s*(\d+)/.exec(body)?.[1];
        if (errcode === '408')
            return 'waiting';
        if (errcode === '404')
            return 'scanned';
        if (errcode === '403')
            return 'cancelled';
        if (errcode === '402')
            return 'expired';
        if (errcode === '405') {
            const code = /wx_code\s*=\s*'([^']+)'/.exec(body)?.[1];
            if (!code)
                throw new Error('WeChat authorization response did not include a code');
            session.oauthCode = code;
            return 'authorized';
        }
        throw new Error('Unrecognized WeChat QR polling response');
    }
    async confirm(session) {
        if (!session.oauthCode)
            throw new Error('Waiting for scan authorization');
        const params = new URLSearchParams({ login_type: 'WX', code: session.oauthCode, state: session.state || (0, device_identity_1.getDeviceIdentity)().guid });
        const callbackHeaders = {
            'User-Agent': YYB_CLIENT_UA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            Referer: WEIXIN_REFERER,
            'sec-ch-ua': '"Not(A:Brand";v="8", "Chromium";v="144"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"Windows"',
            'Sec-Fetch-Dest': 'iframe',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'same-site',
        };
        const callback = await request(`${CALLBACK_URL}?${params}`, session.cookies, { headers: callbackHeaders });
        if (callback.status < 200 || callback.status >= 400)
            throw new Error(`WeChat authorization callback failed (HTTP ${callback.status})`);
        const nickname = extractNickname(callback.body);
        const openid = requiredCookie(session.cookies, 'openid');
        const accessToken = requiredCookie(session.cookies, 'accesstoken');
        const refreshToken = session.cookies.get('refreshtoken') || '';
        const payload = JSON.stringify({ extInfo: { listS: { unionid: { value: [openid] }, user_id: { value: [openid] }, access_token: { value: [accessToken] } }, listI: { user_type: { value: [0] } } } });
        const timestamp = String(Date.now());
        const nonce = String(node_crypto_1.default.randomInt(1000, 10000));
        const signature = node_crypto_1.default.createHash('md5').update(`${payload}${timestamp}${LOGIN_BUFFER_ACCESS_KEY}${nonce}`).digest('hex');
        const response = await request(LOGIN_BUFFER_URL, session.cookies, {
            method: 'POST', body: payload,
            headers: { 'Content-Type': 'application/json', 'Ual-Access-Businessid': 'pc_yyb_auth', 'Ual-Access-Timestamp': timestamp, 'Ual-Access-Nonce': nonce, 'Ual-Access-Signature': signature },
        });
        if (response.status < 200 || response.status >= 300)
            throw new Error(`Unable to obtain WeChat login buffer (HTTP ${response.status})`);
        const data = JSON.parse(response.body.toString('utf8'));
        const loginBuffer = data?.code === 0 ? data?.ext_info?.list_s?.login_buffer?.value?.[0] : '';
        if (typeof loginBuffer !== 'string' || !loginBuffer)
            throw new Error('WeChat login buffer response is invalid');
        let userInfoNickname;
        try {
            const userInfo = await fetchUserInfo(session.cookies, openid, accessToken);
            userInfoNickname = extractUserInfoNickname(userInfo);
        }
        catch {
            // The Go implementation treats profile lookup as best effort.
        }
        session.cookies.clear();
        releaseGuidKeepAlive();
        session.openid = openid;
        session.nickname = userInfoNickname || nickname;
        session.loginBuffer = loginBuffer;
        session.refreshtoken = refreshToken;
        session.accesstoken = accessToken;
        return { openid, loginBuffer };
    }
    async issueCode(session, appId) {
        if (!session.loginBuffer)
            throw new Error('WeChat login session has not been confirmed');
        return (0, native_protocol_1.getNativeWxLoginCode)(session.loginBuffer, appId);
    }
    async refreshLoginBuffer(session) {
        if (!session || !session.openid || !session.refreshtoken)
            throw new Error("缺少刷新凭证（refreshtoken），请重新扫码登录");
        // 字段必须 camelCase（refreshTokenRequest：userInfo/openId/refreshToken/accessToken/loginType），
        // 用 snake_case 服务器解析不到 refreshtoken → code=-109 "RefreshToken empty token"
        const payload = JSON.stringify({ userInfo: { openId: session.openid, refreshToken: session.refreshtoken, accessToken: session.accesstoken || "", loginType: "WX" } });
        const timestamp = String(Date.now());
        const nonce = String(node_crypto_1.default.randomInt(1e3, 1e4));
        const signature = node_crypto_1.default.createHash("md5").update(`${payload}${timestamp}${LOGIN_BUFFER_ACCESS_KEY}${nonce}`).digest("hex");
        const response = await request(REFRESH_TOKEN_URL, session.cookies, {
            method: "POST",
            body: payload,
            headers: { "Content-Type": "application/json", "Ual-Access-Businessid": "pc_yyb_auth", "Ual-Access-Timestamp": timestamp, "Ual-Access-Nonce": nonce, "Ual-Access-Signature": signature }
        });
        if (response.status < 200 || response.status >= 300)
            throw new Error(`Unable to refresh WeChat token (HTTP ${response.status})`);
        const data = asRecord(JSON.parse(response.body.toString("utf8")));
        if (data.code !== 0)
            throw new Error(`WeChat token refresh failed: code=${String(data.code)} msg=${String(data.msg)}`);
        const info = asRecord(data.user_info || data.userInfo);
        const accessToken = String(info.access_token || info.accessToken || "");
        const refreshToken = String(info.refresh_token || info.refreshToken || session.refreshtoken);
        if (!accessToken)
            throw new Error("WeChat token refresh response missing access_token");
        // refresh token 为滚动凭证：刷新接口成功后旧 token 已失效，后续 loginBuffer 请求即使失败，
        // 调用方也必须持久化这里的新 token，避免下一次使用旧 token 永久陷入 40030。
        session.accesstoken = accessToken;
        session.refreshtoken = refreshToken;
        session.cookies.set('openid', session.openid);
        session.cookies.set('accesstoken', accessToken);
        session.cookies.set('refreshtoken', refreshToken);
        // 用新凭证换新 loginBuffer（凭证放 Cookie 头，服务器可能校验）
        const lbPayload = JSON.stringify({ extInfo: { listS: { unionid: { value: [session.openid] }, user_id: { value: [session.openid] }, access_token: { value: [accessToken] } }, listI: { user_type: { value: [0] } } } });
        const ts2 = String(Date.now());
        const nonce2 = String(node_crypto_1.default.randomInt(1e3, 1e4));
        const sig2 = node_crypto_1.default.createHash("md5").update(`${lbPayload}${ts2}${LOGIN_BUFFER_ACCESS_KEY}${nonce2}`).digest("hex");
        try {
            const lbResp = await request(LOGIN_BUFFER_URL, session.cookies, {
                method: "POST",
                body: lbPayload,
                headers: { "Content-Type": "application/json", "Ual-Access-Businessid": "pc_yyb_auth", "Ual-Access-Timestamp": ts2, "Ual-Access-Nonce": nonce2, "Ual-Access-Signature": sig2, "Cookie": `openid=${session.openid}; accesstoken=${accessToken}; refreshtoken=${refreshToken}` }
            });
            if (lbResp.status < 200 || lbResp.status >= 300)
                throw new Error(`Unable to obtain WeChat login buffer (HTTP ${lbResp.status})`);
            const lbData = asRecord(JSON.parse(lbResp.body.toString("utf8")));
            const loginBuffer = lbData.code === 0 ? pickLoginBuffer(lbData) : "";
            if (typeof loginBuffer !== "string" || !loginBuffer) {
                throw new Error(`WeChat login buffer refresh failed: code=${String(lbData.code ?? "unknown")} msg=${String(lbData.msg || "invalid response")}`);
            }
            session.loginBuffer = loginBuffer;
            return { loginBuffer, refreshtoken: refreshToken, accesstoken: accessToken };
        }
        catch (error) {
            throw attachRotatedCredentials(error, refreshToken, accessToken);
        }
    }
    destroy(session) {
        releaseGuidKeepAlive();
        session.cookies.clear();
        session.oauthCode = undefined;
        session.openid = undefined;
        session.nickname = undefined;
        session.loginBuffer = undefined;
        session.refreshtoken = undefined;
        session.accesstoken = undefined;
    }
}
exports.WxLoginService = WxLoginService;
//# sourceMappingURL=service.js.map