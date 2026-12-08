import { DispatchStage, Order } from '../types';

export interface DispatchStageMeta {
  value: DispatchStage;
  label: string;
  shortLabel: string;
  step: number;
  badgeClass: string;
  dotClass: string;
}

export const DISPATCH_STAGES: DispatchStageMeta[] = [
  {
    value: 'PENDING',
    label: 'Pending Dispatch',
    shortLabel: 'Pending',
    step: 0,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  },
  {
    value: 'READY_TO_DISPATCH',
    label: 'Ready to Dispatch',
    shortLabel: 'Ready',
    step: 1,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  {
    value: 'DISPATCHED',
    label: 'Dispatched',
    shortLabel: 'Dispatched',
    step: 2,
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-600',
  },
  {
    value: 'IN_TRANSIT',
    label: 'In Transit',
    shortLabel: 'In Transit',
    step: 3,
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dotClass: 'bg-indigo-600',
  },
  {
    value: 'DELIVERED',
    label: 'Delivered',
    shortLabel: 'Delivered',
    step: 4,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
];

export const DISPATCH_STAGE_MAP: Record<DispatchStage, DispatchStageMeta> = DISPATCH_STAGES.reduce(
  (acc, item) => {
    acc[item.value] = item;
    return acc;
  },
  {} as Record<DispatchStage, DispatchStageMeta>
);

export function getOrderDispatchStage(order: Partial<Order> | null | undefined): DispatchStage {
  if (!order) return 'PENDING';
  const explicit = String(order.dispatchStatus || '').toUpperCase().trim() as DispatchStage;
  if (explicit && explicit in DISPATCH_STAGE_MAP) {
    return explicit;
  }
  const statusText = String(order.status || '').toLowerCase();
  if (/deliv|closed|complete/.test(statusText)) return 'DELIVERED';
  if (/transit/.test(statusText)) return 'IN_TRANSIT';
  if (/dispatch/.test(statusText) || Boolean(String(order.docketNumber || '').trim())) return 'DISPATCHED';
  if (/ready/.test(statusText)) return 'READY_TO_DISPATCH';
  return 'PENDING';
}

export function getDispatchStageMeta(stage: DispatchStage): DispatchStageMeta {
  return DISPATCH_STAGE_MAP[stage] || DISPATCH_STAGE_MAP.PENDING;
}
