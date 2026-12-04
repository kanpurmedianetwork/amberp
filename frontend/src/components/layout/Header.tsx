'use client';

import React from 'react';
import Link from 'next/link';
import { PlusCircle, Database, ArrowLeftRight, Menu } from 'lucide-react';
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
    <header className="bg-white border-b border-slate-200 px-3 py-3 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sticky top-0 z-20 shadow-sm">
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        {/* Mobile Navigation Drawer Trigger */}
        <button
          type="button"
          onClick={toggleMobileMenu}
          className="lg:hidden p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex-shrink-0 mt-0.5 sm:mt-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight leading-snug">
              {title}
            </h1>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider flex-shrink-0 ${
                isPanels
                  ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                  : 'bg-orange-100 text-orange-800 border border-orange-200'
              }`}
            >
              {isPanels ? 'Ambica Panels Mode' : 'Ambica Engineers Mode'}
            </span>
          </div>
          {subtitle && <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 line-clamp-2 sm:line-clamp-none">{subtitle}</p>}
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 flex-wrap pl-11 lg:pl-0">
        {/* Interactive Multi-Company Switcher Pill (Only for multi-company authorized admins) */}
        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 shadow-inner">
          {canSwitchCompany ? (
            <button
              onClick={() => toggleCompany()}
              title="Click to toggle company context between Ambica Engineers & Ambica Panels"
              className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-150 group"
            >
              <div
                className={`w-5 h-5 rounded flex items-center justify-center font-black text-[10px] text-white shadow-sm ${
                  isPanels ? 'bg-indigo-600' : 'bg-orange-600'
                }`}
              >
                {companyProfile.monogram}
              </div>
              <div className="flex flex-col text-left">
                <span className="text-[11px] font-bold text-slate-900 leading-tight">
                  {companyProfile.shortName}
                </span>
                <span className="hidden sm:inline text-[9px] text-slate-500 font-mono">
                  {isPanels ? 'APIPL / Decorative Panels' : 'AELPL / Heavy Machinery'}
                </span>
              </div>
              <div className="ml-0.5 pl-1.5 sm:pl-2 border-l border-slate-200 text-slate-400 group-hover:text-slate-700">
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold">
              <div className="w-5 h-5 rounded flex items-center justify-center font-black text-[10px] text-white shadow-sm bg-orange-600">
                {companyProfile.monogram}
              </div>
              <div className="flex flex-col text-left">
                <span className="text-[11px] font-bold text-slate-900 leading-tight">
                  {companyProfile.shortName}
                </span>
                <span className="hidden sm:inline text-[9px] text-slate-500 font-mono">
                  AELPL / Heavy Machinery
                </span>
              </div>
            </div>
          )}
        </div>

        {/* DB Indicator Badge */}
        <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded text-xs text-slate-600 font-mono">
          <Database className="w-3.5 h-3.5 text-emerald-600" />
          <span>{isPanels ? 'Ambica_Panels_Master' : 'Ambica_Engineers_Master'}</span>
        </div>

        {actionText && actionHref && canCreateEnquiry && (
          <Link
            href={actionHref}
            className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-md text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap ${
              isPanels
                ? 'bg-indigo-600 hover:bg-indigo-700'
                : 'bg-orange-600 hover:bg-orange-700'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>{actionText}</span>
          </Link>
        )}
      </div>
    </header>
  );
}
