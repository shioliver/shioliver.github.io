/* 首页的结构化方案卡片：生成前可以直接改名称、讲解，删除热点，换识别图 */
import { Trash2 } from 'lucide-react';
import type { Plan, PlanHotspot } from '@/features/agent/generate';
import type { AgentImage } from '@/features/agent/images';

export function PlanCard({ plan, images, onChange, disabled }: { plan: Plan; images: AgentImage[]; onChange: (p: Plan) => void; disabled?: boolean }) {
  const hs = (plan.hotspots || []) as PlanHotspot[];
  const setH = (i: number, p: Partial<PlanHotspot>) => onChange({ ...plan, hotspots: hs.map((h, j) => (j === i ? { ...h, ...p } : h)) });
  const t = plan.targetImage ?? 0;
  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-primary/30">
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-primary px-2 py-0.5 text-[11px] font-semibold text-white">方案</span>
        <input disabled={disabled} value={plan.title || ''} onChange={(e) => onChange({ ...plan, title: e.target.value })} aria-label="作品名称" className="min-w-0 flex-1 rounded-lg px-2 py-1 text-[15px] font-semibold outline-none hover:bg-muted focus:bg-muted" />
      </div>
      <div>
        <div className="mb-1.5 text-[11px] text-muted-foreground">识别图（游客扫的那张）</div>
        <div className="flex flex-wrap gap-1.5">
          {images.map((im, i) => (
            <button key={i} disabled={disabled} onClick={() => onChange({ ...plan, targetImage: i, hotspots: hs.map((h) => (h.cardImage === i ? { ...h, cardImage: -1 } : h)) })} className={`relative size-12 overflow-hidden rounded-lg ring-2 ${i === t ? 'ring-primary' : 'ring-transparent opacity-60'}`} title={im.name}>
              <img src={im.dataUrl} alt={im.name} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[11px] text-muted-foreground">开场讲解</div>
        <textarea disabled={disabled} rows={2} value={plan.intro?.text_zh || ''} onChange={(e) => onChange({ ...plan, intro: { ...plan.intro, text_zh: e.target.value } })} className="w-full resize-none rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs leading-relaxed outline-none focus:ring-2 focus:ring-primary/20" />
      </div>
      <div>
        <div className="mb-1.5 text-[11px] text-muted-foreground">热点 {hs.length} 个（点击后弹卡片并讲解）</div>
        <div className="space-y-1.5">
          {hs.map((h, i) => (
            <div key={i} className="rounded-xl bg-muted/50 p-2">
              <div className="flex items-center gap-2">
                <span className="w-5 text-center text-sm">{h.icon}</span>
                <input disabled={disabled} value={h.name_zh} onChange={(e) => setH(i, { name_zh: e.target.value })} aria-label="热点名称" className="min-w-0 flex-1 rounded-md bg-transparent px-1 text-sm font-medium outline-none focus:bg-white" />
                <select disabled={disabled} value={h.cardImage} onChange={(e) => setH(i, { cardImage: Number(e.target.value) })} aria-label="卡片图" className="max-w-[7.5rem] rounded-md bg-white px-1 py-0.5 text-[11px] outline-none">
                  <option value={-1}>截取识别图</option>
                  {images.map((im, j) => (j === t ? null : <option key={j} value={j}>卡片：{im.name}</option>))}
                </select>
                <button disabled={disabled} aria-label="删除这个热点" onClick={() => onChange({ ...plan, hotspots: hs.filter((_, j) => j !== i) })} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-3.5" /></button>
              </div>
              <textarea disabled={disabled} rows={2} value={h.narration_zh} onChange={(e) => setH(i, { narration_zh: e.target.value })} aria-label="讲解" className="mt-1 w-full resize-none rounded-md bg-white/70 px-2 py-1 text-[11.5px] leading-relaxed text-slate-600 outline-none focus:bg-white" />
            </div>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">可以直接改上面的内容，也可以在输入框里说要怎么改。点「按这个方案生成」后会严格照这份方案搭建。</p>
    </div>
  );
}
