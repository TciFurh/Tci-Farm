"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGuidKeepAlive = startGuidKeepAlive;
const node_crypto_1 = require("node:crypto");
const node_tls_1 = require("node:tls");
/**
 * 应用宝 guid 激活通道（wss://yybadaccessuse.3g.qq.com/pcyyb/subscribe）。
 *
 * 关键点：guid 只有在 subscribe 长连接保持在线时才被网关视为「有效设备」。
 * 只发一次 PING 拿到 PONG 就断开，扫码回调阶段 guid 已离线，
 * pcyyb_oauth 会稳定返回 403 {"code":-107,"msg":"RC_NO_AUTH_ERR"}。
 */
function encodeFrame(opcode, payload) {
    const mask = node_crypto_1.randomBytes(4);
    const body = Buffer.from(payload);
    for (let i = 0; i < body.length; i++)
        body[i] ^= mask[i & 3];
    const header = [0x80 | opcode];
    if (body.length < 126) {
        header.push(0x80 | body.length);
    }
    else if (body.length <= 0xffff) {
        header.push(0x80 | 126, body.length >> 8, body.length & 0xff);
    }
    else {
        header.push(0x80 | 127);
        const big = Buffer.alloc(8);
        big.writeUInt32BE(body.length >>> 0, 4);
        header.push(...big);
    }
    return Buffer.concat([Buffer.from(header), Buffer.from(mask), body]);
}
function startGuidKeepAlive(url, guid, options = {}) {
    const intervalMs = options.intervalMs || 8000;
    const maxMs = options.maxMs || 10 * 60 * 1000;
    const target = new URL(url);
    const host = target.hostname;
    const port = target.port ? Number(target.port) : 443;
    const reqPath = `${target.pathname}${target.search}`;
    const payload = Buffer.from(JSON.stringify({ guid, type: 2 }), 'utf8');
    let socket = null;
    let stopped = false;
    let timer = null;
    let pongCount = 0;
    const send = () => {
        if (stopped || !socket || socket.destroyed)
            return;
        socket.write(encodeFrame(0x9, payload));
    };
    const stop = () => {
        stopped = true;
        if (timer)
            clearInterval(timer);
        timer = null;
        if (socket)
            socket.destroy();
    };
    const connect = () => {
        if (stopped)
            return;
        socket = node_tls_1.connect({ host, port, servername: host });
        let buffer = Buffer.alloc(0);
        let upgraded = false;
        socket.setNoDelay(true);
        socket.on('error', () => undefined);
        socket.on('close', () => {
            if (timer)
                clearInterval(timer);
            timer = null;
            if (!stopped)
                setTimeout(connect, 2000);
        });
        socket.on('secureConnect', () => {
            const key = node_crypto_1.randomBytes(16).toString('base64');
            socket.write([
                `GET ${reqPath} HTTP/1.1`,
                `Host: ${host}`,
                'Upgrade: websocket',
                'Connection: Upgrade',
                `Sec-WebSocket-Key: ${key}`,
                'Sec-WebSocket-Version: 13',
                '\r\n',
            ].join('\r\n'));
        });
        socket.on('data', (chunk) => {
            buffer = Buffer.concat([buffer, chunk]);
            if (!upgraded) {
                const end = buffer.indexOf('\r\n\r\n');
                if (end < 0)
                    return;
                const head = buffer.subarray(0, end).toString('utf8');
                if (!/^HTTP\/1\.1 101\b/m.test(head)) {
                    socket.destroy();
                    return;
                }
                upgraded = true;
                buffer = buffer.subarray(end + 4);
                send();
                timer = setInterval(send, intervalMs);
            }
            while (buffer.length >= 2) {
                const opcode = buffer[0] & 0x0f;
                const len0 = buffer[1] & 0x7f;
                let offset = 2;
                let length = len0;
                if (len0 === 126) {
                    if (buffer.length < 4)
                        return;
                    length = buffer.readUInt16BE(2);
                    offset = 4;
                }
                else if (len0 === 127) {
                    if (buffer.length < 10)
                        return;
                    length = buffer.readUInt32BE(6);
                    offset = 10;
                }
                if (buffer.length < offset + length)
                    return;
                buffer = buffer.subarray(offset + length);
                if (opcode === 0xa) {
                    pongCount += 1;
                }
                else if (opcode === 0x8) {
                    socket.destroy();
                    return;
                }
            }
        });
    };
    connect();
    const maxTimer = setTimeout(stop, maxMs);
    maxTimer.unref?.();
    return {
        get pongs() { return pongCount; },
        close: stop,
    };
}
//# sourceMappingURL=ws-keepalive.js.map