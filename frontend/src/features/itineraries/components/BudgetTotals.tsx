import { Alert } from '@/components/Alert';
import { Card } from '@/components/Card';
import { DataTable } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { formatMoney } from '@/lib/formatMoney';
import type { BudgetSummary } from '../api';
import { SUMMARY_LABELS } from '../budget';
import { formatCalendarDate } from '../format';

/** ITN-14: the totals by category and by day. The backend works them out, one block per currency, platform currency first. */
export function BudgetTotals({ summary, onRetry }: { summary: BudgetSummary; onRetry: () => void }) {
  if (summary.totals.length === 0) {
    return <EmptyState title="No costs yet" description="Add a budget entry or a transport cost to see the totals." />;
  }
  // ITN-18: with every cost already in that currency nothing was converted, and `rateDate` would only be today.
  const converted = summary.totals.some((total) => total.currency !== summary.convertedTotal?.currency) ? summary.convertedTotal : undefined;
  return (
    <>
      <p className="field-hint">
        Totals include activity costs and bookings linked to a day.
        {summary.totals.length > 1 ? ' Amounts in different currencies are totalled separately.' : ''}
      </p>
      {summary.convertedUnavailable ? (
        <div className="budget-block">
          <Alert variant="warning" hint="The totals below are in the original currencies. Try again in a few minutes." onRetry={onRetry}>
            {summary.convertedUnavailableReason ?? 'A converted total is not available right now.'}
          </Alert>
        </div>
      ) : null}
      {converted ? (
        <section className="budget-block" aria-label="Converted total">
          <Card title={`Converted total in ${converted.currency}`}>
            <p className="budget-total">Total: {formatMoney(converted.totalCents, converted.currency)}</p>
            <p className="field-hint">Exchange rate date: {formatCalendarDate(converted.rateDate)}</p>
          </Card>
        </section>
      ) : null}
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
