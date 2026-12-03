import { Card } from '@/components/Card';
import { DataTable } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { formatMoney } from '@/lib/formatMoney';
import type { BudgetSummary } from '../api';
import { SUMMARY_LABELS } from '../budget';
import { formatCalendarDate } from '../format';

/** ITN-14: the totals by category and by day. The backend works them out, one block per currency, platform currency first. */
export function BudgetTotals({ summary }: { summary: BudgetSummary }) {
  if (summary.totals.length === 0) {
    return <EmptyState title="No costs yet" description="Add a budget entry or a transport cost to see the totals." />;
  }
  return (
    <>
      <p className="field-hint">
        Totals include activity costs and bookings linked to a day.
        {summary.totals.length > 1 ? ' Amounts in different currencies are totalled separately.' : ''}
      </p>
      {summary.totals.map(({ currency, totalCents, byCategory, byDay }) => (
        <section key={currency} className="budget-block" aria-label={`Total in ${currency}`}>
          <Card title={`Total in ${currency}`}>
            <p className="budget-total">Total: {formatMoney(totalCents, currency)}</p>
            <DataTable
              caption={`${currency} by category`}
              rows={byCategory}
              rowKey={(row) => row.category}
              columns={[
                { id: 'category', header: 'Category', cell: (row) => SUMMARY_LABELS[row.category] },
                { id: 'total', header: 'Total', cell: (row) => <span className="nowrap">{formatMoney(row.totalCents, currency)}</span> },
              ]}
            />
            <DataTable
              caption={`${currency} by day`}
              rows={byDay}
              rowKey={(row) => row.dayId}
              columns={[
                { id: 'day', header: 'Day', cell: (row) => `Day ${row.dayNumber} · ${formatCalendarDate(row.date)}` },
                { id: 'total', header: 'Total', cell: (row) => <span className="nowrap">{formatMoney(row.totalCents, currency)}</span> },
              ]}
            />
          </Card>
        </section>
      ))}
    </>
  );
}
