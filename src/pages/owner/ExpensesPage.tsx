import { Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { DateRangeFilter } from '@/components/DateRangeFilter'
import { dateRangePresets, type DateRange } from '@/lib/date-ranges'
import {
  AsyncView,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  DataTable,
  Dialog,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui'
import { paymentMethodLabels } from '@/config/business'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import { formatDate, formatMoney, formatNumber, toMajorUnits, toMinorUnits } from '@/lib/format'
import { deleteExpense, expenseCategoryLabels, listExpenses, saveExpense, type ExpenseInput } from '@/services/expenses'
import { useSettings } from '@/store/settings'
import type { PaymentMethod } from '@/types/common'
import type { Expense, ExpenseCategory } from '@/types/gym'

const categoryOptions = Object.entries(expenseCategoryLabels).map(([value, label]) => ({ value, label }))

/** Record, categorise, edit and delete running costs. Feeds Analytics and the dashboard. */
export function ExpensesPage() {
  const [range, setRange] = useState<DateRange>(() => dateRangePresets()[0].range)
  const [category, setCategory] = useState<ExpenseCategory | 'all'>('all')
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Expense | null>(null)
  const expenses = useAsync(() => listExpenses({ from: range.from, to: range.to, category }), [range.from, range.to, category])
  const remove = useAction(deleteExpense, { success: 'Expense deleted.' })

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Running costs used for estimated profit."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" /> Add expense
          </Button>
        }
      />
      <Card className="mb-6">
        <CardContent className="grid gap-4 lg:grid-cols-[1fr_14rem] lg:items-end">
          <DateRangeFilter value={range} onChange={setRange} />
          <Select label="Category" value={category} onChange={(event) => setCategory(event.target.value as ExpenseCategory | 'all')} options={[{ value: 'all', label: 'All categories' }, ...categoryOptions]} />
        </CardContent>
      </Card>

      <AsyncView state={expenses} loading={<Skeleton className="h-96 rounded-xl" />}>
        {(rows) => {
          const currency = rows[0]?.amount.currency
          const total = currency ? rows.reduce((sum, expense) => sum + expense.amount.amountMinor, 0) : 0
          const byCategory = Object.keys(expenseCategoryLabels)
            .map((key) => ({ key: key as ExpenseCategory, amount: rows.filter((expense) => expense.category === key).reduce((sum, expense) => sum + expense.amount.amountMinor, 0) }))
            .filter((item) => item.amount > 0)
            .sort((a, b) => b.amount - a.amount)
          return (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <StatCard label="Total" value={currency ? formatMoney({ amountMinor: total, currency }) : '—'} hint={`${formatNumber(rows.length)} expenses`} />
                {byCategory.slice(0, 3).map((item) => (
                  <StatCard key={item.key} label={expenseCategoryLabels[item.key]} value={formatMoney({ amountMinor: item.amount, currency: currency! })} hint={`${Math.round((item.amount / total) * 100)}% of total`} />
                ))}
              </div>
              <Card>
                <DataTable
                  caption="Expenses"
                  rows={rows}
                  getRowKey={(expense) => expense.id}
                  empty={<EmptyState icon={Receipt} title="No expenses in this period" action={<Button onClick={() => setEditing('new')}>Add expense</Button>} />}
                  mobileCard={(expense) => (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 text-sm">
                        <p className="font-medium">{expense.description}</p>
                        <p className="text-muted-foreground">
                          {formatDate(expense.spentOn)} · {expenseCategoryLabels[expense.category]}
                        </p>
                        <p className="font-medium">{formatMoney(expense.amount)}</p>
                      </div>
                      <RowActions expense={expense} onEdit={() => setEditing(expense)} onDelete={() => setDeleting(expense)} />
                    </div>
                  )}
                  columns={[
                    { key: 'date', header: 'Date', cell: (expense) => formatDate(expense.spentOn) },
                    { key: 'description', header: 'Description', className: 'whitespace-normal', cell: (expense) => <span className="font-medium">{expense.description}</span> },
                    { key: 'category', header: 'Category', hideBelow: 'md', cell: (expense) => <StatusBadge tone="neutral">{expenseCategoryLabels[expense.category]}</StatusBadge> },
                    { key: 'method', header: 'Paid by', hideBelow: 'xl', cell: (expense) => paymentMethodLabels[expense.method] },
                    { key: 'amount', header: 'Amount', align: 'right', cell: (expense) => formatMoney(expense.amount) },
                    { key: 'actions', header: <span className="sr-only">Actions</span>, align: 'right', cell: (expense) => <RowActions expense={expense} onEdit={() => setEditing(expense)} onDelete={() => setDeleting(expense)} /> },
                  ]}
                />
              </Card>
            </div>
          )
        }}
      </AsyncView>

      <Dialog size="lg" open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add expense' : 'Edit expense'}>
        {editing !== null && <ExpenseForm expense={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        tone="danger"
        title="Delete this expense?"
        description={deleting ? `${deleting.description} · ${formatMoney(deleting.amount)} on ${formatDate(deleting.spentOn)}. Profit figures will change. This cannot be undone.` : undefined}
        confirmLabel="Delete expense"
        onConfirm={async () => {
          if (!deleting || !(await remove.run(deleting.id)).ok) throw new Error('Not deleted')
        }}
      />
    </>
  )
}

function RowActions({ expense, onEdit, onDelete }: { expense: Expense; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit ${expense.description}`}>
        <Pencil aria-hidden="true" />
      </Button>
      <Button variant="ghost" size="icon" onClick={onDelete} aria-label={`Delete ${expense.description}`} className="hover:text-danger">
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  )
}

function ExpenseForm({ expense, onDone }: { expense: Expense | null; onDone: () => void }) {
  const { regional } = useSettings()
  const currency = expense?.amount.currency ?? regional.currency
  const [values, setValues] = useState({
    category: expense?.category ?? ('other' as ExpenseCategory),
    description: expense?.description ?? '',
    amount: expense ? String(toMajorUnits(expense.amount)) : '',
    spentOn: expense?.spentOn ?? today(),
    method: expense?.method ?? ('upi' as PaymentMethod),
  })
  const save = useAction((input: ExpenseInput) => saveExpense(input, (major) => toMinorUnits(major, currency), expense?.id), { success: expense ? 'Expense updated.' : 'Expense added.' })
  const errors = save.fieldErrors

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await save.run({ ...values, amountMajor: Number(values.amount), currency })
    if (result.ok) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Input label="Description" required value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} error={errors.description} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Category" value={values.category} onChange={(event) => setValues({ ...values, category: event.target.value as ExpenseCategory })} options={categoryOptions} />
        <Input label={`Amount (${currency})`} required type="number" min="0" step="any" inputMode="decimal" value={values.amount} onChange={(event) => setValues({ ...values, amount: event.target.value })} error={errors.amount} />
        <Input label="Date" required type="date" max={today()} value={values.spentOn} onChange={(event) => setValues({ ...values, spentOn: event.target.value })} error={errors.spentOn} />
        <Select label="Paid by" value={values.method} onChange={(event) => setValues({ ...values, method: event.target.value as PaymentMethod })} options={Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label: label.replace(' (gateway)', '') }))} />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isBusy}>
          {save.isBusy ? 'Saving…' : expense ? 'Save changes' : 'Add expense'}
        </Button>
      </div>
    </form>
  )
}
