'use client';

import { useState } from 'react';

interface FilterBarProps {
  tagTiers: { core: string[]; sub: string[]; mode: string[] };
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
  status: string;
  onStatus: (value: string) => void;
  onReset: () => void;
  count: number;
}

export default function FilterBar({ tagTiers, selectedTag, onSelectTag, status, onStatus, onReset, count }: FilterBarProps) {
  const [expanded, setExpanded] = useState(false);
  const common = tagTiers.core.slice(0, 5);
  const groups = [
    { label: '类型', tags: tagTiers.core },
    { label: '细分玩法', tags: tagTiers.sub },
    { label: '模式与平台', tags: tagTiers.mode },
  ];
  const button = 'px-2.5 py-1 rounded text-sm border border-[#3d4450] hover:border-[#66c0f4]';
  const selectTag = (tag: string) => {
    onSelectTag(selectedTag === tag ? null : tag);
    setExpanded(false);
  };

  return (
    <div className="sticky top-0 z-30 bg-[#1b2838]/95 backdrop-blur-md border-b border-[#2a475e] shadow-lg">
      <div className="max-w-7xl mx-auto px-2 md:px-8 py-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button className={button} onClick={() => { onReset(); setExpanded(false); }}>全部游戏</button>
          <div className="hidden md:flex gap-1.5">
            {common.map(tag => <button key={tag} aria-pressed={tag === selectedTag} className={button + ' aria-pressed:bg-[#285578]'} onClick={() => selectTag(tag)}>{tag}</button>)}
          </div>
          <button aria-expanded={expanded} aria-controls="catalog-filters" className={button} onClick={() => setExpanded(!expanded)}>
            {expanded ? '收起筛选' : selectedTag || '更多筛选'}
          </button>
          <select aria-label="游玩状态" className="bg-[#202d39] rounded px-1 py-1 text-sm border border-[#3d4450]" value={status} onChange={event => onStatus(event.target.value)}>
            <option value="">所有状态</option>
            <option value="playing">游玩中</option><option value="cleared">已通关</option>
            <option value="completed">全成就</option><option value="on-hold">搁置</option><option value="dropped">放弃</option>
          </select>
          <span aria-live="polite" className="ml-auto text-xs text-[#b6c8d7]">{count} 款</span>
        </div>
        {expanded && <div id="catalog-filters" className="mt-2 max-h-[55dvh] overflow-auto space-y-2">
          {groups.map(group => <div key={group.label} className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#b6c8d7] mr-2">{group.label}</span>
            {group.tags.map(tag => <button key={tag} aria-pressed={selectedTag === tag} className={button + ' aria-pressed:bg-[#285578]'} onClick={() => selectTag(tag)}>{tag}</button>)}
          </div>)}
        </div>}
      </div>
    </div>
  );
}
