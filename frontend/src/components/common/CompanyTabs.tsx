'use client';

import React from 'react';
import { CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';

interface CompanyTabsProps {
  selected?: CompanyEntity | 'ALL';
  selectedCompany?: CompanyEntity | 'ALL';
  onChange: (company: CompanyEntity | 'ALL') => void;
  counts?: {
    all?: number;
    engineers?: number;
    panels?: number;
    ALL?: number;
    AMBICA_ENGINEERS?: number;
    AMBICA_PANELS?: number;
  };
}

export function CompanyTabs({ selected, selectedCompany, onChange, counts }: CompanyTabsProps) {
  const { canAccessPanels } = useAuth();
  const currentSelected = canAccessPanels ? selected || selectedCompany || 'ALL' : 'AMBICA_ENGINEERS';

  if (!canAccessPanels) {
    const count = counts?.engineers ?? counts?.AMBICA_ENGINEERS;
    return (
      <div className="inline-flex items-center gap-2 text-xs text-slate-600 font-medium">
        <span className="w-2 h-2 rounded-full bg-orange-600" />
        <span>Ambica Engineers</span>
        {count !== undefined && (
          <span className="px-1.5 py-0.5 rounded-md bg-slate-200/70 text-slate-700 text-[11px] font-mono tabular-nums">
            {count}
          </span>
        )}
      </div>
    );
  }

  const tabs = [
    {
      id: 'ALL' as const,
      label: 'All Entities',
      count: counts?.all ?? counts?.ALL,
      dotColor: 'bg-slate-900',
    },
    {
      id: 'AMBICA_ENGINEERS' as const,
      label: 'Ambica Engineers',
      count: counts?.engineers ?? counts?.AMBICA_ENGINEERS,
      dotColor: 'bg-orange-600',
    },
    {
      id: 'AMBICA_PANELS' as const,
      label: 'Ambica Panels',
      count: counts?.panels ?? counts?.AMBICA_PANELS,
      dotColor: 'bg-indigo-600',
    },
  ];

  return (
    <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/60 border border-slate-200/90 rounded-lg text-xs">
      {tabs.map((tab) => {
        const isSelected = currentSelected === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all ${
              isSelected
                ? 'bg-white text-slate-900 font-medium shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${tab.dotColor}`} />
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="text-[10px] font-mono text-slate-500 tabular-nums">{tab.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
