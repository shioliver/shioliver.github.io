import { useEffect, useState } from 'react';
import { Bot, SlidersHorizontal } from 'lucide-react';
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
    { k: 'agent' as const, label: 'Agent', icon: Bot },
    { k: 'props' as const, label: '属性 / 讲解', icon: SlidersHorizontal },
  ];
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="glass flex shrink-0 gap-1 rounded-full p-1 shadow-soft ring-1 ring-white" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.k}
            role="tab"
            aria-selected={tab === t.k}
            onClick={() => setTab(t.k)}
            className={cn('flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition', tab === t.k ? 'bg-ink text-white' : 'text-slate-600 hover:bg-white')}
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
