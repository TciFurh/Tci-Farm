import React from 'react';
import { img } from '../../infrastructure/engine/assets';
import { Avatar, GameIcon, Frame, Ribbon, valley } from '../components/Frame';
import type { Account } from '../../infrastructure/engine/client';
export const guides: Record<'login' | 'help', [string, ...[string, string][]][]> = {
  help: [
    ['开始经营', ['/农场登录', '查看登录方式'], ['/农场账号', '查看与切换账号']],
    ['农场日常', ['/农场概览', '等级、资产与今日操作'], ['/我的农场', '成熟时间、缺水与超变'], ['/农场背包', '分类查看库存']],
    ['自动管理', ['/农场设置', '查看全部 25 项设置'], ['/农场设置 5 关', '关闭自动卖果实'], ['/我的农场 2', '查看第 2 个农场']]
  ],
  login: [
    ['扫码登录', ['/农场登录 QQ', '用手机 QQ 扫码，180 秒内有效'], ['/农场登录 微信', '微信扫码，2 分钟内有效']],
    ['已绑定账号', ['/农场登录 续码', '为已绑定的 QQ 农场续码'], ['/农场登录 续码 QQ号', '有多个离线农场时指定号码']],
    ['手动登录', ['/农场登录 输码 <code>', '请仅在私聊中输入完整登录码']]
  ]
};
export function guideSections(kind: keyof typeof guides, master = false): typeof guides.help {
  if (kind !== 'help' || !master) return guides[kind];
  return [...guides.help, ['主人管理', ['/农场素材', '查看素材包与安装状态'], ['/农场检查素材', '检查图片完整性']]];
}
export function Guide({ kind, master = false }: { kind: keyof typeof guides; master?: boolean }) {
  const help = kind === 'help';
  return (
    <Frame
      kind={kind}
      title={help ? '农场帮助' : '登录农场'}
      subtitle={help ? '点击下方按钮，或发送对应指令' : '请在私聊中操作，勿转发二维码或登录码'}
    >
      {guideSections(kind, master).map(([title, ...rows], i) => (
        <section key={title} className={help ? 'chapter' : 'ticket'}>
          {help ? (
            <h2>
              <GameIcon id={[10002, 10007, 1027, 10001][i]} />
              {title}
              <small>0{i + 1}</small>
            </h2>
          ) : (
            <Ribbon>{title}</Ribbon>
          )}
          {rows.map(([cmd, desc]) => (
            <div className="line" key={cmd}>
              <b className="cmd">{cmd}</b>
              <span className="dim">{desc}</span>
            </div>
          ))}
        </section>
      ))}
    </Frame>
  );
}
export type AccountList = { mine: Account[]; defaultId: string; offset: number; total: number };
export function Accounts({ mine, defaultId, offset, total }: AccountList) {
  return (
    <Frame kind="account" title="我的账号" subtitle={'已绑定 ' + total + ' 个农场'}>
      {mine.length === 0 ? (
        <section>还没有绑定农场，点击登录开始经营。</section>
      ) : (
        mine.map((a, i) => <Identity key={a.id} {...{ a, defaultId, i, offset }} />)
      )}
      <section className="manual">
        <Ribbon>账号管理</Ribbon>
        <div className="line">
          <b>/农场账号 默认 2</b>
          <span>切换默认农场</span>
        </div>
        <div className="line">
          <b>/农场账号 解绑 2</b>
          <span>保留账号与挂机</span>
        </div>
        <div className="line">
          <b>/农场账号 删除 2</b>
          <span>删除账号并停止挂机</span>
        </div>
        <p className="dim">将 2 换成上方的农场序号。</p>
      </section>
    </Frame>
  );
}

function Identity({ a, defaultId, i, offset }: { a: Account; defaultId: string; i: number; offset: number }) {
  return (
    <section className={'namecard style' + ((offset + i) % 3)}>
      <img className="vista" src={valley() || undefined} alt="" />
      <span className="index">{offset + i + 1}</span>
      <Avatar src={img(a.avatar || a.status?.avatarUrl)} name={a.name} level={a.status?.level ? String(a.status.level) : undefined} />
      <div className="identity">
        <strong>{a.name}</strong>
        <div className="dim">
          {a.platform === 'wx' ? '微信' : 'QQ'}　{a.status?.nickname || ''}
        </div>
      </div>
      <div className="flags">
        {String(a.id) === defaultId && <span className="default">默认</span>}
        <b className={a.running ? 'live' : 'offline'}>{a.running ? '在线' : '离线'}</b>
      </div>
    </section>
  );
}
export function AccountDetail({ a, index, defaultId }: { a: Account; index: number; defaultId: string }) {
  return (
    <Frame kind="account" title="账号管理" subtitle={'农场编号 #' + a.id}>
      <Identity a={a} defaultId={defaultId} i={index - 1} offset={0} />
      <section>
        <Ribbon>经营信息</Ribbon>
        <div className="line">
          <span>默认农场</span>
          <b>{defaultId === String(a.id) ? '是' : '否'}</b>
        </div>
        <div className="line">
          <span>挂机状态</span>
          <b>{a.running ? '运行中' : '未运行'}</b>
        </div>
      </section>
    </Frame>
  );
}
