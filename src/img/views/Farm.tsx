import React from 'react';
import { Art, Avatar, Bar, GameIcon, Frame, Lock, Ribbon, Sprout } from '../components/Frame';
import type * as panels from '../../features/farm/presentation/panels';
type Panel<K extends keyof typeof panels> = ReturnType<(typeof panels)[K]>;
export function Overview({ data: d }: { data: Panel<'overview'> }) {
  const a = d.account;
  const work = Object.values(d.today).map((count, i) => ({ count, label: ['收获', '务农', '播种', '施肥', '任务'][i] }));
  return (
    <Frame kind="overview" title="农场概览" subtitle={[a.platform, a.uin].filter(Boolean).join('　')}>
      <div className="profile">
        <Avatar src={a.avatar} name={a.name} level={String(a.level)} />
        <div className="owner">
          <div className="line">
            <strong>{a.name}</strong>
            <span className={a.connected ? 'live' : 'offline'}>{a.connected ? '在线 ' + a.uptime : '离线'}</span>
          </div>
          <Bar value={d.exp.pct}>
            {d.exp.current} / {d.exp.needed}　{d.exp.pct}%
          </Bar>
        </div>
      </div>
      <div className="stats">
        <span>每小时 +{d.exp.perHour}</span>
        <span>距升级 {d.exp.leftHours}</span>
        <span>在种 {d.exp.planted} 块</span>
      </div>
      <section>
        <Ribbon>我的资产</Ribbon>
        <div className="currency">
          {Object.entries(d.assets).map(([key, v], i) => {
            const label = ['金币', '点券', '钻石', '金豆豆'][i];
            return (
              <div key={key}>
                <Art src={d.icons[key]} alt={label} />
                <span>{label}</span>
                <strong>{v}</strong>
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <Ribbon>今日作业　{d.todayTotal} 次</Ribbon>
        <div className="work">
          {work.map((w, i) => (
            <div key={w.label}>
              <div className="medal">
                <GameIcon id={[10001, 10009, 1022, 1011, 1030][i]} />
              </div>
              <b>{w.label}</b>
              <strong>{w.count}</strong>
            </div>
          ))}
        </div>
      </section>
    </Frame>
  );
}
type Plot = Panel<'farm'>['lands'][number];
function LandTile({ land: l, index }: { land: Plot; index: number }) {
  const state = l.locked ? 'locked' : l.empty ? 'empty' : l.dead ? 'dead' : l.ripe ? 'ripe' : 'growing';
  return (
    <div className={'tile ' + state + ' ' + l.soilClass}>
      <div className="line">
        <small>{String(l.id ?? index + 1).padStart(2, '0')}</small>
        <small>
          {l.soil}
          {l.upReady ? ' ↑' : ''}
        </small>
      </div>
      <div className="plot">{l.locked ? <Lock /> : l.empty ? <Sprout /> : <Art src={l.img} alt={l.displayPlant} />}</div>
      {l.locked ? (
        <b>{l.needLevel ? l.needLevel + ' 级解锁' : '未解锁'}</b>
      ) : l.empty ? (
        <b>空地</b>
      ) : (
        <>
          <b>
            {l.displayPlant} {l.season && <small>{l.season}</small>}
          </b>
          <Bar value={l.dead ? 0 : l.ripe ? 100 : l.pct} />
          <div className="stage">{l.dead ? '已枯死' : l.ripe ? '可收获' : l.tick}</div>
          {!l.dead && !l.ripe && <small>{l.matureAt}</small>}
          {l.needs.length > 0 && <div className="needs">{l.careText}</div>}
          {l.mutants.map((m) => (
            <small key={m.id} className="mutant">
              {m.img && <img width="24" src={m.img} />} {m.name || '超变'}
            </small>
          ))}
        </>
      )}
    </div>
  );
}
export function Land({ data: d, filter = '' }: { data: Panel<'farm'>; filter?: '' | keyof Panel<'farm'>['filters'] }) {
  const visible = filter ? d.filters[filter] : d.lands;
  const s = d.summary;
  return (
    <Frame
      kind="land"
      title={filter ? filter + ' · ' + visible.length + ' 块' : '我的农场'}
      subtitle={d.account.name + '　·　' + s.total + ' 块土地'}
      tag={'超变 ' + d.mutTotal + '　·　待照料 ' + d.filters.待照料.length + ' 块'}
    >
      <section className="fieldStats">
        <div className="totals">
          {[s.ripe, s.growing, s.empty, s.dead].map((v, i) => (
            <div key={i}>
              {['可收获', '生长中', '空地', '枯死'][i]} <strong>{v}</strong>
            </div>
          ))}
        </div>
        <div className="line">
          <b>{s.ripe ? '已有作物成熟' : d.nextText === '—' ? '暂无成熟倒计时' : '下次成熟 ' + d.nextText}</b>
          <span>
            缺水 {s.needWater}　杂草 {s.needWeed}　害虫 {s.needBug}
          </span>
        </div>
      </section>
      {filter && d.lands.length > 0 && !visible.length && <section>当前没有{filter}的地块，点击「全部」查看农田。</section>}
      {!d.lands.length && <section>暂无土地数据，请确认农场在线后刷新。</section>}
      <div className="grid grid-cols-4 gap-3">
        {visible.map((l, i) => (
          <LandTile key={i} land={l} index={i} />
        ))}
      </div>
    </Frame>
  );
}
export function Bag({ data: d, page = 1, pages = 1 }: { data: Panel<'bag'>; page?: number; pages?: number }) {
  return (
    <Frame
      kind="bag"
      title="农场背包"
      subtitle={d.account.name + '　·　' + d.totalKinds + ' 种物品　' + d.totalCount + ' 件'}
      tag={page + ' / ' + pages + ' 页'}
    >
      {!d.groups.length && <section>背包里暂时没有物品。</section>}
      {d.groups.map((g) => (
        <section key={g.cat}>
          <h2 className="shelf">
            <Sprout />
            {g.label}
            <small>
              {g.count} 种　共 {g.total} 件
            </small>
          </h2>
          <div className="grid grid-cols-4 gap-3">
            {g.items.map((v, i) => (
              <div className={'slot ' + g.cat} key={i}>
                <b>{v.name}</b>
                <Art src={v.img} alt={v.name} />
                <div className="line">
                  {v.locked ? <Lock /> : <span />}
                  <strong>×{v.count}</strong>
                </div>
                {v.mut && <small className="mutant">{v.mut}</small>}
              </div>
            ))}
          </div>
        </section>
      ))}
    </Frame>
  );
}
export function Settings({ data: d }: { data: Panel<'settings'> }) {
  return (
    <Frame kind="settings" title="农场设置" subtitle={d.account.name + '　·　' + d.total + ' 项　' + d.time} tag="按编号或名称修改">
      {d.groups.map((g) => (
        <section key={g.name}>
          <Ribbon>{g.name}</Ribbon>
          {g.items.map((i) => (
            <div className="line option" key={i.no}>
              <span className="num">{String(i.no).padStart(2, '0')}</span>
              <div className="flex-1">
                {i.name}
                {i.hint && <div className="dim">{i.hint}</div>}
              </div>
              <b className={i.isBool ? 'switch ' + (i.on ? 'on' : 'off') : 'setting'}>{i.valueText}</b>
            </div>
          ))}
        </section>
      ))}
      <section className="example">
        修改示例　/农场设置 2 5 关<div className="dim">关闭第 2 个农场的自动卖果实。省略农场序号会修改默认账号。</div>
      </section>
    </Frame>
  );
}
