import React from 'react';
import css from '../styles/farm.css';
import { assets } from '../../infrastructure/engine/assets';

export const valley = assets.background;
export function Sprout() {
  return (
    <svg viewBox="0 0 68 56" width="62" height="51" fill="none" stroke="#794219" strokeWidth="3" strokeLinecap="round">
      <path d="M34 51Q34 31 26 24M34 40Q35 28 45 17" strokeWidth="6" />
      <path d="M32 32Q8 38 3 10Q31 7 32 32Z" fill="#a5cf33" />
      <path d="M37 30Q33 4 65 3Q63 29 37 30Z" fill="#bde545" />
      <path d="M10 15q12 0 17 11M43 20q6-10 15-11" stroke="#eeff98" strokeWidth="4" />
      <path d="M10 50Q15 40 25 42Q36 31 47 42Q55 41 59 50Z" fill="#c27839" />
    </svg>
  );
}
export function Lock() {
  return (
    <svg viewBox="0 0 48 52" width="38" height="42">
      <path d="M12 24V15a12 12 0 0124 0v9" stroke="#fff6d8" strokeWidth="7" fill="none" />
      <rect x="4" y="19" width="40" height="32" rx="10" fill="#fff6d8" />
      <path d="M21 42v-6a5 5 0 116 0v6" fill="#865535" />
    </svg>
  );
}
export function Star({ value }: { value: React.ReactNode }) {
  return (
    <span className="star">
      <svg viewBox="0 0 80 76">
        <path
          stroke="#bc691e"
          strokeWidth="3"
          fill="#ffc02c"
          d="M34 6Q40-1 46 6L56 20 73 24Q80 26 76 34L65 48 66 65Q66 75 57 72L40 66 23 72Q14 75 14 65L15 48 4 34Q0 26 7 24L24 20Z"
        />
        <path d="M10 30L28 25 40 8 51 24 68 29 51 31 40 19 31 31Z" fill="#ffe98a" />
      </svg>
      <b>{value}</b>
    </span>
  );
}
export function Avatar({ src, name, level }: { src?: string; name: string; level?: string }) {
  return (
    <div className="portrait">
      {src ? <img src={src} alt={name} /> : <Sprout />}
      {level && <Star value={level} />}
    </div>
  );
}
export function GameIcon({ id }: { id: number }) {
  return <Art src={assets.item(id)} alt="" />;
}
type Kind = 'overview' | 'land' | 'bag' | 'settings' | 'account' | 'login' | 'help' | 'materials';
export function Frame({
  kind,
  title,
  subtitle,
  children,
  tag,
  notice
}: {
  kind: Kind;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  tag?: string;
  notice?: string;
}) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="UTF-8" />
        <link rel="stylesheet" href={css} />
      </head>
      <body>
        <main id="farm" className={kind}>
          <header>
            {kind === 'settings' || kind === 'account' ? (
              <div className="binding">
                {Array.from({ length: 11 }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
            ) : (
              <img className="scene" src={valley() || undefined} alt="" />
            )}
            <div className="sign">
              <Sprout />
              <h1>{title}</h1>
            </div>
            {kind === 'bag' && (
              <div className="awning">
                {Array.from({ length: 12 }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
            )}
          </header>
          <div className="board">
            <div className="subtitle">
              <span>{subtitle}</span>
            </div>
            <article>
              {notice && <section className="result-banner">{notice}</section>}
              {children}
            </article>
            <footer>
              <span>✦　/农场帮助</span>
              <span>{tag || 'Tci-Farm'}</span>
            </footer>
          </div>
        </main>
      </body>
    </html>
  );
}
export function Bar({ value, children }: { value: number; children?: React.ReactNode }) {
  return (
    <div className="bar">
      <i style={{ width: Math.max(0, Math.min(100, value || 0)) + '%' }} />
      {children && <b>{children}</b>}
    </div>
  );
}
export function Art({ src, alt }: { src?: string; alt: string }) {
  return src ? <img className="art" src={src} alt={alt} /> : <span className="art glyph">{alt.slice(0, 1) || '?'}</span>;
}
export function Ribbon({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="ribbon">
      <span>✦</span>
      {children}
      <span>✦</span>
    </h2>
  );
}
