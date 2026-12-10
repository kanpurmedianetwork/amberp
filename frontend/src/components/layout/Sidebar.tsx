'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Package,
  FileQuestion,
  ShoppingCart,
  Truck,
  FileText,
  Receipt,
  History,
  Settings,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';
import { useMobileMenu } from '../../lib/mobile-menu-context';
import { apiRequest } from '../../lib/api';

interface NavSection {
  title: string;
  items: {
    name: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }[];
}

const navSections: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { name: 'Dashboard', href: '/', icon: LayoutDashboard },
      { name: 'Customers', href: '/customers', icon: Users },
      { name: 'Products', href: '/products', icon: Package },
    ],
  },
  {
    title: 'Sales Pipeline',
    items: [
      { name: 'Enquiries', href: '/enquiries', icon: FileQuestion },
      { name: 'Quotations', href: '/quotations', icon: FileText },
      { name: 'Proforma Invoices', href: '/pi', icon: Receipt },
      { name: 'Purchase Orders', href: '/orders', icon: ShoppingCart },
      { name: 'Dispatch Flow', href: '/dispatch', icon: Truck },
    ],
  },
  {
    title: 'Archive & Admin',
    items: [
      { name: 'Document Archive', href: '/documents', icon: History },
      { name: 'Admin & Audit', href: '/admin', icon: ShieldCheck, adminOnly: true },
      { name: 'Settings', href: '/settings', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, isAdmin } = useAuth();
  const { setActiveCompany, companyProfile, isPanels, canSwitchCompany } = useCompany();
  const { mobileMenuOpen, closeMobileMenu } = useMobileMenu();
  const [pendingIpCount, setPendingIpCount] = useState(0);

  useEffect(() => {
    closeMobileMenu();
  }, [pathname]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    let lastCheckedAt = 0;

    const fetchPending = (force = false) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (!force && now - lastCheckedAt < 90_000) return;
      lastCheckedAt = now;
      apiRequest<{ pendingCount: number }>('/admin/ip-approvals')
        .then((res) => {
          if (active) setPendingIpCount(res.pendingCount || 0);
        })
        .catch(() => {});
    };

    fetchPending(true);
    const interval = setInterval(() => fetchPending(true), 180_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchPending(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAdmin]);

  return (
    <>
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={closeMobileMenu}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[#111318] border-r border-white/[0.08] text-slate-300 flex flex-col flex-shrink-0 h-[100dvh] lg:h-screen lg:sticky lg:top-0 transform transition-transform duration-200 ease-out lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="min-h-14 py-2.5 px-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {isPanels ? (
              <div className="w-8 h-8 rounded-md bg-black border border-white/15 overflow-hidden p-0.5 flex items-center justify-center flex-shrink-0 shadow-xs">
                <img
                  src="/panels-logo.png"
                  alt={companyProfile.fullName}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-md bg-white p-0.5 flex items-center justify-center flex-shrink-0 shadow-xs">
                <img
                  src="/favicon.gif"
                  alt={companyProfile.fullName}
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <div
                className="font-semibold text-white text-[11px] tracking-tight leading-snug break-words"
                title={companyProfile.fullName}
              >
                {companyProfile.fullName}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={closeMobileMenu}
            className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Workspace Switcher (Multi-Company Admin) or Scoped Label */}
        {canSwitchCompany ? (
          <div className="px-3 pt-3 pb-1">
            <div className="grid grid-cols-2 gap-1 bg-white/[0.05] p-1 rounded-lg border border-white/[0.08] text-[11px]">
              <button
                type="button"
                onClick={() => setActiveCompany('AMBICA_ENGINEERS')}
                className={`py-1.5 px-2 rounded-md text-center font-medium transition-all inline-flex items-center justify-center gap-1.5 ${
                  !isPanels
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <img
                  src="/favicon.gif"
                  alt=""
                  className="w-3.5 h-3.5 rounded-[3px] bg-white p-[1px] object-contain flex-shrink-0"
                />
                <span>Engineers</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveCompany('AMBICA_PANELS')}
                className={`py-1.5 px-2 rounded-md text-center font-medium transition-all inline-flex items-center justify-center gap-1.5 ${
                  isPanels
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <img
                  src="/panels-logo.png"
                  alt=""
                  className="w-3.5 h-3.5 rounded-[3px] bg-black object-contain flex-shrink-0"
                />
                <span>Panels</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="px-3 pt-3 pb-1">
            <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.06] flex items-center gap-2 text-[10.5px] leading-tight text-slate-300 font-medium">
              <img
                src="/favicon.gif"
                alt=""
                className="w-4 h-4 rounded-[3px] bg-white p-[1px] object-contain flex-shrink-0"
              />
              <span>{companyProfile.fullName}</span>
            </div>
          </div>
        )}

        {/* Navigation Sections */}
        <nav className="flex-1 px-3 py-3 space-y-5 overflow-y-auto">
          {navSections.map((section) => {
            const items = section.items.filter((item) => !item.adminOnly || isAdmin);
            if (items.length === 0) return null;

            return (
              <div key={section.title} className="space-y-1">
                <div className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  {section.title}
                </div>
                {items.map((item) => {
                  const isActive =
                    pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
                  const Icon = item.icon;
                  const showPendingBadge = item.href === '/admin' && pendingIpCount > 0;

                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={closeMobileMenu}
                      className={`relative flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] transition-colors ${
                        isActive
                          ? 'bg-white/[0.1] text-white font-medium'
                          : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                      }`}
                    >
                      {isActive && (
                        <span
                          className={`absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r ${
                            isPanels ? 'bg-indigo-400' : 'bg-orange-500'
                          }`}
                        />
                      )}
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 flex-shrink-0 ${
                            isActive ? 'text-white' : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      {showPendingBadge && (
                        <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold tabular-nums flex-shrink-0">
                          {pendingIpCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* User Profile & Sign Out */}
        <div className="p-3 border-t border-white/[0.08] space-y-2">
          <div className="px-2.5 py-2 rounded-lg bg-white/[0.04] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
              <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-[11px] font-semibold text-white flex-shrink-0">
                {user?.name ? user.name[0] : 'U'}
              </div>
              <div className="overflow-hidden min-w-0">
                <div className="text-xs font-medium text-white truncate">
                  {user?.name || 'Employee'}
                </div>
                <div className="text-[10px] text-slate-400 truncate">{user?.role || 'VIEWER'}</div>
              </div>
            </div>
          </div>

          <button
            onClick={() => logout()}
            className="w-full flex items-center justify-center gap-2 py-1.5 px-3 hover:bg-white/[0.06] text-slate-400 hover:text-red-300 rounded-lg text-xs font-medium transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
