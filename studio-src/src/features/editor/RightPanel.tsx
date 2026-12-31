import { useEffect, useState } from 'react';
import { MessageSquare, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEditorStore } from '@/stores/editor';
import type { SceneObject } from '@/types/scene';
import { Inspector } from './Inspector';
import { AgentPanel } from './AgentPanel';

/** 编辑器右栏：Agent 对话 / 属性 */
export function RightPanel({ onPreview }: { onPreview: (d: SceneObject) => void }) {
  const [tab, setTab] = useState<'agent' | 'props'>('agent');
  const selectedId = useEditorStore((s) => s.selectedId);
  useEffect(() => {
    if (selectedId) setTab('props');
  }, [selectedId]);
  const TABS = [
    { k: 'agent' as const, label: '对话编辑', icon: MessageSquare },
    { k: 'props' as const, label: '属性', icon: SlidersHorizontal },
  ];
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="glass flex shrink-0 gap-0.5 rounded-2xl p-1 shadow-soft ring-1 ring-white" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.k}
            role="tab"
            aria-selected={tab === t.k}
            onClick={() => setTab(t.k)}
            className={cn('flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition [&_svg]:stroke-[1.75]', tab === t.k ? 'bg-primary text-white shadow-float' : 'text-slate-600 hover:bg-white')}
          >
            <t.icon className="size-3.5" />
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">{tab === 'agent' ? <AgentPanel /> : <Inspector onPreview={onPreview} />}</div>
    </div>
  );
}
