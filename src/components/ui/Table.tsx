import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface Column<Row> {
  key: string
  header: ReactNode
  cell: (row: Row) => ReactNode
  align?: 'left' | 'right'
  /** Hide on small screens to keep the table readable on phones. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

interface DataTableProps<Row> {
  columns: Column<Row>[]
  rows: Row[]
  getRowKey: (row: Row) => string
  /** Describes the table for screen readers. */
  caption: string
  /** Shown instead of the table when there are no rows. */
  empty?: ReactNode
  /**
   * Card layout for phones. When given, phones (< 768px) see a list of cards instead
   * of a sideways-scrolling table.
   */
  mobileCard?: (row: Row) => ReactNode
}

const hideClasses = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' }

/**
 * Typed data table. Columns describe how to render each cell, so pages only declare
 * what to show. Scrolls sideways on narrow screens instead of breaking the layout.
 */
export function DataTable<Row>({ columns, rows, getRowKey, caption, empty, mobileCard }: DataTableProps<Row>) {
  if (rows.length === 0 && empty) return <>{empty}</>

  return (
    <>
    {mobileCard && (
      <ul aria-label={caption} className="divide-y md:hidden">
        {rows.map((row) => (
          <li key={getRowKey(row)} className="px-4 py-3">
            {mobileCard(row)}
          </li>
        ))}
      </ul>
    )}
    <div className={cn('relative overflow-x-auto', mobileCard && 'hidden md:block')}>
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b text-left text-[0.68rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  'px-5 py-2.5 font-medium whitespace-nowrap',
                  column.align === 'right' && 'text-right',
                  column.hideBelow && hideClasses[column.hideBelow],
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getRowKey(row)} className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/40">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    'px-5 py-3 align-middle whitespace-nowrap',
                    column.align === 'right' && 'text-right tabular-nums',
                    column.hideBelow && hideClasses[column.hideBelow],
                    column.className,
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  )
}
