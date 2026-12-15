"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDeviceIdentity = getDeviceIdentity;
exports.appstoreDeviceCookies = appstoreDeviceCookies;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const runtime_paths_1 = require("../../config/runtime-paths");
/**
 * 应用宝桌面客户端的设备身份。
 * 扫码回调会校验 guid + qimei 这一整套 Cookie，缺任一项或 guid 与二维码 state 不一致，
 * pcyyb_oauth 固定返回 403 / -107。生成一次后落盘复用，与官方客户端行为一致。
 */
const FILE_NAME = 'wx-device-identity.json';
let cached = null;
function randomHex(length) {
    return node_crypto_1.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}
function createIdentity() {
    return {
        guid: randomHex(32),
        qimei36: randomHex(36).toUpperCase(),
        qimeiUuid42: randomHex(42).toUpperCase(),
        qimeiFingerprint: randomHex(32).toLowerCase(),
        qimeiH38: randomHex(38).toUpperCase(),
        yybClientId: node_crypto_1.randomUUID(),
    };
}
function isValid(value) {
    return !!value && typeof value === 'object'
        && /^[0-9a-f]{32}$/.test(String(value.guid || ''))
        && typeof value.qimei36 === 'string' && value.qimei36.length > 0
        && typeof value.yybClientId === 'string' && value.yybClientId.length > 0;
}
function getDeviceIdentity() {
    if (cached)
        return cached;
    const file = process.env.WX_DEVICE_IDENTITY_FILE || (0, runtime_paths_1.getDataFile)(FILE_NAME);
    try {
        const parsed = JSON.parse(node_fs_1.readFileSync(file, 'utf8'));
        if (isValid(parsed)) {
            cached = parsed;
            return cached;
        }
    }
    catch {
        // 首次运行或文件损坏，重新生成。
    }
    const identity = createIdentity();
    try {
        node_fs_1.mkdirSync(node_path_1.dirname(file), { recursive: true });
        node_fs_1.writeFileSync(file, JSON.stringify(identity, null, 2), { mode: 0o600 });
    }
    catch {
        // 落盘失败不影响本次扫码，只是下次会换新身份。
    }
    cached = identity;
    return identity;
}
/** 官方客户端的 qq.com 设备 Cookie，二维码页 / 轮询 / 回调全程携带。 */
function appstoreDeviceCookies() {
    const identity = getDeviceIdentity();
    return {
        'yybClient-id': identity.yybClientId,
        guid: identity.guid,
        qimei36: identity.qimei36,
        _qimei_uuid42: identity.qimeiUuid42,
        _qimei_fingerprint: identity.qimeiFingerprint,
        _qimei_q36: '',
        _qimei_h38: identity.qimeiH38,
        pkgname: '',
        from_channel: '',
        appid: 'wxd44977328b36e647',
        login_from: 'platform_login',
        login_method: 'fast_login',
        channel: '2700200113',
        wx_sdk_version: '1.0.0.0',
        androws_version: '5.10.8100.6910',
        logintype: '',
        openid: '',
        refreshtoken: '',
        nickname: '',
        head_img_url: '',
        scope: '',
    };
}
//# sourceMappingURL=device-identity.js.map