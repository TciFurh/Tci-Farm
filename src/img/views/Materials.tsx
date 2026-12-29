import React from 'react';
import { Frame, Ribbon, Art, valley } from '../components/Frame';
import { assets } from '../../infrastructure/engine/assets';
import type { describePack } from '../../infrastructure/materials/manage';

type Pack = ReturnType<typeof describePack>;
export type MaterialPanel = {
  title: string;
  packs: Pack[];
  missing?: { id: string; count: number }[];
};
function PackArt({ pack }: { pack: Pack }) {
  const src = pack.key === 'scene' ? valley() : pack.key === 'mutant' ? assets.mutant(1) : assets.item(20001);
  return (
    <div className={'pack-art pack-' + pack.key}>
      <Art src={src} alt={pack.name} />
    </div>
  );
}
export function Materials({ title, packs, missing }: MaterialPanel) {
  const images = packs.reduce((n, p) => n + p.images, 0);
  const installed = packs.filter((p) => p.state === '已安装').length;
  return (
    <Frame kind="materials" title="素材管理" subtitle={title} tag="机器人主人专用">
      {missing ? (
        <section>
          <Ribbon>本次运行 · 缺图记录</Ribbon>
          {missing.length ? (
            missing.map((r) => (
              <div className="line pack-miss" key={r.id}>
                <span>{r.id}</span>
                <b>{r.count} 次</b>
              </div>
            ))
          ) : (
            <p className="pack-note">本次运行暂无缺图记录</p>
          )}
          <p className="dim pack-note">仅显示出现次数最多的 20 项。点击「检查」核对本地图片。</p>
        </section>
      ) : (
        <>
          <section className="totals pack-totals">
            <div>
              素材包<strong>{packs.length}</strong>
            </div>
            <div>
              图片总数<strong>{images}</strong>
            </div>
            <div>
              额外安装<strong>{installed}</strong>
            </div>
          </section>
          {packs.map((p) => (
            <section key={p.key} className="pack">
              <div className="pack-row">
                <PackArt pack={p} />
                <div className="pack-info">
                  <div className="line">
                    <h2>{p.name}</h2>
                    <span className={p.state === '已安装' ? 'live' : p.state === '内置' ? 'default' : 'needs'}>{p.state}</span>
                  </div>
                  <div>
                    {p.count} 项　·　{p.images} 张图片
                  </div>
                  <div className="line dim">
                    <span>清单版本 {p.version}</span>
                    <span>{p.size} MiB</span>
                  </div>
                </div>
              </div>
              {p.detail && <div className="pack-result">{p.detail}</div>}
            </section>
          ))}
          <section className="pack-guide">
            <b>内置图片可直接使用</b>
            <p className="dim">点击「检查」校验完整性。按包操作可发送 /农场修复素材 超变</p>
          </section>
        </>
      )}
    </Frame>
  );
}
