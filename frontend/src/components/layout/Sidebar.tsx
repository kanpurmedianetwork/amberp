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
  FileText,
  Receipt,
  History,
  Settings,
  LogOut,
  Flame,
  ShieldCheck,
  Building2,
  ArrowLeftRight,
  X,
} from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';
import { useMobileMenu } from '../../lib/mobile-menu-context';
import { apiRequest } from '../../lib/api';

const navItems = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'Customers', href: '/customers', icon: Users },
  { name: 'Products', href: '/products', icon: Package },
  { name: 'Enquiries', href: '/enquiries', icon: FileQuestion },
  { name: 'Orders', href: '/orders', icon: ShoppingCart },
  { name: 'Quotations', href: '/quotations', icon: FileText },
  { name: 'Proforma Invoices', href: '/pi', icon: Receipt },
  { name: 'Document History', href: '/documents', icon: History },
  { name: 'Admin & Audit Hub', href: '/admin', icon: ShieldCheck, adminOnly: true },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, isAdmin } = useAuth();
  const { setActiveCompany, toggleCompany, companyProfile, isPanels, canSwitchCompany } = useCompany();
  const { mobileMenuOpen, closeMobileMenu } = useMobileMenu();
  const [pendingIpCount, setPendingIpCount] = useState(0);

  // Close mobile drawer automatically after navigating
  useEffect(() => {
    closeMobileMenu();
  }, [pathname]);

  // Poll pending IP approval badge for Admin (Mohit) every 30s without hammering on every route transition
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const fetchPending = () => {
      apiRequest<{ pendingCount: number }>('/admin/ip-approvals')
        .then((res) => {
          if (active) setPendingIpCount(res.pendingCount || 0);
        })
        .catch(() => {});
    };
    fetchPending();
    const interval = setInterval(fetchPending, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isAdmin]);

  const getRoleBadgeColor = (role?: string) => {
    switch (role) {
      case 'ADMIN':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'SALES':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'OPERATIONS':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-300';
    }
  };

  const visibleNavItems = navItems.filter((item) => !item.adminOnly || user?.role === 'ADMIN');

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={closeMobileMenu}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 border-r border-slate-800 text-slate-300 flex flex-col flex-shrink-0 h-screen lg:sticky lg:top-0 transform transition-transform duration-200 ease-out lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded flex items-center justify-center font-black text-white text-lg tracking-wider shadow-md transition-colors flex-shrink-0 ${
                isPanels ? 'bg-indigo-600 shadow-indigo-600/30' : 'bg-orange-600 shadow-orange-600/30'
              }`}
            >
              {companyProfile.monogram}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-white text-sm tracking-tight leading-tight truncate">
                {isPanels ? 'AMBICA PANELS' : 'AMBICA ENGINEERS'}
              </div>
              <div className="text-[10px] text-slate-400 font-mono tracking-widest uppercase truncate">
                {isPanels ? 'Decorative & Press Plates' : 'Sales & Document ERP'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={closeMobileMenu}
            className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Switch Mode Box (Multi-Company Admin) or Active Entity Indicator */}
        {canSwitchCompany ? (
          <div className="mx-3 mt-3 p-2 bg-slate-950/80 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 mb-1.5 px-1">
              <span className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Switch Entity Mode</span>
              </span>
              <button
                onClick={toggleCompany}
                className="text-orange-400 hover:text-orange-300 flex items-center gap-1 font-mono text-[10px] transition-colors"
                title="Toggle between Ambica Engineers and Ambica Panels"
              >
                <ArrowLeftRight className="w-3 h-3" /> Toggle
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 bg-slate-900 p-1 rounded border border-slate-800 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveCompany('AMBICA_ENGINEERS')}
                className={`py-1 px-1.5 rounded text-center font-bold transition-all ${
                  !isPanels
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                Engineers
              </button>
              <button
                type="button"
                onClick={() => setActiveCompany('AMBICA_PANELS')}
                className={`py-1 px-1.5 rounded text-center font-bold transition-all ${
                  isPanels
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                Panels
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-3 mt-3 px-3 py-2 bg-slate-950/80 rounded-lg border border-slate-800 flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
              <Building2 className="w-3.5 h-3.5 text-orange-500" />
              <span>Ambica Engineers</span>
            </span>
            <span className="px-1.5 py-0.5 rounded bg-orange-600/20 text-orange-400 border border-orange-500/30 text-[9px] font-bold uppercase">
              Scoped
            </span>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <div className="px-3 py-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            Operations
          </div>
          {visibleNavItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            const Icon = item.icon;
            const showPendingBadge = item.href === '/admin' && pendingIpCount > 0;

            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={closeMobileMenu}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 lg:py-2 rounded-md text-xs font-medium transition-colors ${
                  isActive
                    ? isPanels
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'bg-orange-600 text-white font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span className="truncate">{item.name}</span>
                </span>
                {showPendingBadge && (
                  <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-black animate-pulse flex-shrink-0">
                    {pendingIpCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Cloud & Firebase Indicator */}
        <div className="px-4 py-2 border-t border-slate-800/80 bg-slate-950/40 text-[11px] flex items-center justify-between text-slate-400">
          <span className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span>Cloud Firestore (erp0120)</span>
          </span>
          <span className="font-mono text-[10px] text-emerald-400 font-bold">Active</span>
        </div>

        {/* Authenticated Employee Profile & Logout */}
        <div className="p-3 border-t border-slate-800 bg-slate-950 space-y-2.5">
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
              <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                {user?.name ? user.name[0] : 'U'}
              </div>
              <div className="overflow-hidden min-w-0">
                <div className="text-xs font-semibold text-white truncate">{user?.name || 'Employee'}</div>
                <div className="text-[10px] text-slate-400 truncate">{user?.email}</div>
              </div>
            </div>
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border uppercase flex-shrink-0 ${getRoleBadgeColor(user?.role)}`}>
              {user?.role || 'VIEWER'}
            </span>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-slate-900 hover:bg-red-950/60 border border-slate-800 hover:border-red-800/60 text-slate-400 hover:text-red-300 rounded-lg text-xs font-semibold transition-all group"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-red-400 transition-colors" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
