/* 轻量 SVG 图表（不额外引入图表库） */
export function Sparkline({ data, color = '#ef4444', height = 56, fill = true, className }: { data: number[]; color?: string; height?: number; fill?: boolean; className?: string }) {
  const w = 220;
  if (!data.length) return <svg className={className} viewBox={`0 0 ${w} ${height}`} />;
  const max = Math.max(...data), min = Math.min(...data), span = max - min || 1;
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, height - 6 - ((v - min) / span) * (height - 14)] as const);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const id = `g${color.replace('#', '')}`;
  const last = pts[pts.length - 1];
  return (
    <svg className={className} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill ? <path d={`${line} L${w},${height} L0,${height} Z`} fill={`url(#${id})`} /> : null}
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill={color} stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

export function MiniBars({ data, color = '#12b886', height = 56, className }: { data: number[]; color?: string; height?: number; className?: string }) {
  const max = Math.max(1, ...data);
  return (
    <div className={className} style={{ height, display: 'flex', alignItems: 'flex-end', gap: 4 }}>
      {data.map((v, i) => (
        <div key={i} style={{ flex: 1, height: `${Math.max(8, (v / max) * 100)}%`, background: color, opacity: i === data.length - 1 ? 1 : 0.35 + (i / data.length) * 0.5, borderRadius: 999 }} />
      ))}
    </div>
  );
}

/** 分段进度条（参考 Carelink 的 X 光分析条） */
export function SegmentBar({ value, color = '#1f6bff', segments = 3 }: { value: number; color?: string; segments?: number }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: segments }, (_, i) => {
        const f = Math.max(0, Math.min(1, value * segments - i));
        return (
          <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full" style={{ width: `${f * 100}%`, background: color }} />
          </div>
        );
      })}
    </div>
  );
}
