import { createErrors, isBlank, isIsoDate } from '@/domain/validation'
import { today } from '@/lib/clock'
import type { Id, IsoDate, PaymentMethod } from '@/types/common'
import type { Expense, ExpenseCategory } from '@/types/gym'
import { db, mutate, newId } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'

export const expenseCategoryLabels: Record<ExpenseCategory, string> = {
  rent: 'Rent',
  salaries: 'Salaries',
  utilities: 'Utilities',
  equipment: 'Equipment',
  maintenance: 'Maintenance',
  marketing: 'Marketing',
  other: 'Other',
}

/** Newest first. */
export function listExpenses({ from, to, category }: { from?: IsoDate; to?: IsoDate; category?: ExpenseCategory | 'all' } = {}): Promise<Expense[]> {
  return respond(
    db()
      .expenses.filter((expense) => (!from || expense.spentOn >= from) && (!to || expense.spentOn <= to))
      .filter((expense) => !category || category === 'all' || expense.category === category)
      .sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.id.localeCompare(a.id)),
  )
}

export interface ExpenseInput {
  category: ExpenseCategory
  description: string
  amountMajor: number
  currency: string
  spentOn: IsoDate
  method: PaymentMethod
}

export function validateExpenseInput(input: ExpenseInput): Record<string, string> {
  const check = createErrors()
  if (isBlank(input.description)) check.add('description', 'Describe the expense.')
  if (!Number.isFinite(input.amountMajor) || input.amountMajor <= 0) check.add('amount', 'Enter an amount above zero.')
  if (!isIsoDate(input.spentOn)) check.add('spentOn', 'Choose a date.')
  else if (input.spentOn > today()) check.add('spentOn', 'Expenses cannot be in the future.')
  return check.errors
}

export function saveExpense(input: ExpenseInput, toMinor: (major: number) => number, expenseId?: Id): Promise<Expense> {
  return perform(() => {
    const errors = validateExpenseInput(input)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const values = {
        category: input.category,
        description: input.description.trim(),
        amount: { amountMinor: toMinor(input.amountMajor), currency: input.currency },
        spentOn: input.spentOn,
        method: input.method,
      }
      if (expenseId) {
        const expense = draft.expenses.find((item) => item.id === expenseId)
        if (!expense) throw new ServiceError('This expense no longer exists.')
        Object.assign(expense, values)
        return expense
      }
      const expense: Expense = { id: newId('exp'), ...values }
      draft.expenses.push(expense)
      return expense
    })
  })
}

export function deleteExpense(expenseId: Id): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      const index = draft.expenses.findIndex((item) => item.id === expenseId)
      if (index === -1) throw new ServiceError('This expense no longer exists.')
      draft.expenses.splice(index, 1)
    }),
  )
}
