'use client';

import React from 'react';
import Link from 'next/link';
import { Plus, ArrowLeftRight, Menu } from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';
import { useMobileMenu } from '../../lib/mobile-menu-context';

interface HeaderProps {
  title: string;
  subtitle?: string;
  actionText?: string;
  actionHref?: string;
}

export function Header({ title, subtitle, actionText, actionHref }: HeaderProps) {
  const { canCreateEnquiry } = useAuth();
  const { toggleCompany, companyProfile, isPanels, canSwitchCompany } = useCompany();
  const { toggleMobileMenu } = useMobileMenu();

  return (
    <header className="bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 py-3 sm:px-6 sm:h-16 flex items-center justify-between gap-3 sticky top-0 z-20">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={toggleMobileMenu}
          className="lg:hidden p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex-shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
        {canSwitchCompany && (
          <button
            type="button"
            onClick={() => toggleCompany()}
            title="Switch active company"
            className="inline-flex items-center gap-1.5 sm:gap-2 h-8 px-2 sm:px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
          >
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${isPanels ? 'bg-indigo-600' : 'bg-orange-600'}`}
            />
            <span className="hidden sm:inline">{companyProfile.shortName}</span>
            <span className="sm:hidden font-bold">{companyProfile.monogram}</span>
            <ArrowLeftRight className="w-3 h-3 text-slate-400 flex-shrink-0" />
          </button>
        )}

        {actionText && actionHref && canCreateEnquiry && (
          <Link
            href={actionHref}
            className={`inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-lg text-white text-xs font-medium transition-colors whitespace-nowrap ${
              isPanels
                ? 'bg-indigo-600 hover:bg-indigo-700'
                : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            <Plus className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="hidden sm:inline">{actionText}</span>
            <span className="sm:hidden">New</span>
          </Link>
        )}
      </div>
    </header>
  );
}
