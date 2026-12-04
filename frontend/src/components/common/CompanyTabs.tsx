'use client';

import React from 'react';
import { CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { Layers } from 'lucide-react';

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

  const allTabs = [
    {
      id: 'ALL' as const,
      label: 'All Entities',
      shortLabel: 'All',
      count: counts?.all ?? counts?.ALL,
      icon: Layers,
      activeColor: 'bg-slate-900 text-white shadow-sm border-slate-900',
      badgeColor: 'bg-slate-800 text-slate-200',
    },
    {
      id: 'AMBICA_ENGINEERS' as const,
      label: 'Ambica Engineers',
      shortLabel: 'Engineers',
      count: counts?.engineers ?? counts?.AMBICA_ENGINEERS,
      monogram: 'AE',
      activeColor: 'bg-orange-600 text-white shadow-sm border-orange-600',
      badgeColor: 'bg-orange-700 text-orange-100',
    },
    {
      id: 'AMBICA_PANELS' as const,
      label: 'Ambica Panels',
      shortLabel: 'Panels',
      count: counts?.panels ?? counts?.AMBICA_PANELS,
      monogram: 'AP',
      activeColor: 'bg-indigo-600 text-white shadow-sm border-indigo-600',
      badgeColor: 'bg-indigo-700 text-indigo-100',
    },
  ];

  const tabs = canAccessPanels
    ? allTabs
    : allTabs.filter((t) => t.id === 'AMBICA_ENGINEERS');

  return (
    <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium">
      {tabs.map((tab) => {
        const isSelected = currentSelected === tab.id;
        const Icon = tab.icon;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md transition-all ${
              isSelected
                ? `${tab.activeColor} font-semibold`
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 border border-transparent'
            }`}
          >
            {tab.monogram && (
              <span
                className={`w-4 h-4 rounded text-[9px] font-black flex items-center justify-center ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.monogram}
              </span>
            )}
            {Icon && <Icon className="w-3.5 h-3.5" />}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  isSelected ? tab.badgeColor : 'bg-slate-200 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
