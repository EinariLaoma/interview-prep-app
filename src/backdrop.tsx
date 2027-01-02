import type { CSSProperties } from 'react'
/** 全屏底幕：色团铺底，上面一条彩绸似的路贯穿五个标签页。上沿淡出到 --cap，与系统状态栏接成一片。 */
export function Backdrop({ at }: { at: number }) {
  return <div className="backdrop" aria-hidden><div className="mesh" /><div className="silk" style={{ '--at': at } as CSSProperties}><svg viewBox="0 0 2400 1000" preserveAspectRatio="none">
    <defs>
      <linearGradient id="k1" x1="0" x2="1">{[1, 2, 3, 4, 5, 4, 3, 2, 1].map((n, i) => <stop key={i} offset={i / 8} stopColor={`var(--k${n})`} />)}</linearGradient>
      <linearGradient id="k2" x1="0" x2="1">{[4, 5, 4, 3, 2, 1, 2, 3, 4].map((n, i) => <stop key={i} offset={i / 8} stopColor={`var(--k${n})`} />)}</linearGradient>
      <linearGradient id="shine" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".75" /><stop offset=".22" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
    </defs>
    {[['M-60 300C220 120 420 380 760 300S1240 90 1560 250 2100 430 2460 230L2460 420C2120 610 1900 420 1560 430S1060 330 760 500 240 420 -60 560Z', 'k1', .72], ['M-60 620C200 760 420 520 760 620S1260 800 1600 640 2140 560 2460 700L2460 860C2140 740 1900 820 1600 830S1040 900 760 790 220 880 -60 800Z', 'k2', .62]].map(([d, g, o]) => <g key={g as string}><path d={d as string} fill={`url(#${g})`} opacity={o as number} /><path d={d as string} fill="url(#shine)" className="shine" /></g>)}
    <path className="thread" d="M-60 560C240 420 480 660 760 500S1200 420 1560 430 2120 610 2460 420" /><path className="thread" d="M-60 590C240 450 480 690 760 530S1200 450 1560 460 2120 640 2460 450" opacity=".5" />
  </svg></div></div>
}
