import type { ReactNode } from 'react';
import clsx from 'clsx';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Card } from './Card';
import { formatCurrency } from '../lib/money';

interface KpiCardProps {
  label: string;
  valueCents: number;
  comparisonCents?: number | null; // budgeted/expected value
  comparisonLabel?: string;
  previousMonthCents?: number | null;
  tooltip?: string;
  icon?: ReactNode;
  positiveIsGood?: boolean; // whether an increase vs previous month is good (income) or bad (expenses)
  onClick?: () => void;
}

export function KpiCard({
  label,
  valueCents,
  comparisonCents,
  comparisonLabel,
  previousMonthCents,
  tooltip,
  icon,
  positiveIsGood = true,
  onClick,
}: KpiCardProps) {
  const pctChange =
    previousMonthCents != null && previousMonthCents !== 0
      ? ((valueCents - previousMonthCents) / Math.abs(previousMonthCents)) * 100
      : null;

  const changeIsGood = pctChange == null ? null : positiveIsGood ? pctChange >= 0 : pctChange <= 0;

  return (
    <Card
      className={clsx('p-5 flex flex-col gap-2', onClick && 'cursor-pointer hover:shadow-md transition-shadow')}
      {...(onClick ? { onClick } : {})}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400" title={tooltip}>
          {label}
        </span>
        {icon}
      </div>
      <div className="text-2xl font-semibold text-slate-900 dark:text-slate-50 tnum">{formatCurrency(valueCents)}</div>
      <div className="flex items-center gap-3 text-xs">
        {comparisonCents != null && (
          <span className="text-slate-500 dark:text-slate-400">
            {comparisonLabel ?? 'Budgeted'}: <span className="tnum">{formatCurrency(comparisonCents)}</span>
          </span>
        )}
        {pctChange != null && (
          <span
            className={clsx(
              'flex items-center gap-0.5 font-medium',
              changeIsGood === null ? 'text-slate-400' : changeIsGood ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            )}
          >
            {Math.abs(pctChange) < 0.5 ? <Minus size={12} /> : pctChange > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
            {Math.abs(pctChange).toFixed(0)}% vs last month
          </span>
        )}
      </div>
    </Card>
  );
}
