import { Download, FileUp } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { Button, DataTable, Dialog, Notice, StatusBadge } from '@/components/ui'
import { useAction } from '@/hooks/useAction'
import { downloadText, parseCsv } from '@/lib/csv'
import { formatNumber } from '@/lib/format'
import { importColumns, importMembers, importTemplateCsv, previewMemberImport, type ImportRowResult } from '@/services/members'

const MAX_FILE_BYTES = 1024 * 1024

/**
 * CSV import in two steps: choose a file -> preview every row with validation -> import
 * the valid rows. The file is read in the browser; nothing is uploaded anywhere.
 */
export function ImportMembersDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog size="xl" open={open} onClose={onClose} title="Import members from CSV" description="Simulated import: records are added to this demo session only.">
      {open && <ImportFlow onDone={onClose} />}
    </Dialog>
  )
}

function ImportFlow({ onDone }: { onDone: () => void }) {
  const [fileName, setFileName] = useState<string | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ missingColumns: string[]; results: ImportRowResult[] } | null>(null)
  const runImport = useAction(importMembers, {
    success: ({ imported, withPlan }) => `Imported ${imported} ${imported === 1 ? 'member' : 'members'}${withPlan ? `, ${withPlan} with an unpaid membership` : ''}.`,
  })

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    setPreview(null)
    setReadError(null)
    if (!file) return
    setFileName(file.name)
    if (!file.name.toLowerCase().endsWith('.csv')) return setReadError('Choose a .csv file. In Excel or Google Sheets use File → Download → CSV.')
    if (file.size > MAX_FILE_BYTES) return setReadError('The file is larger than 1 MB. Split it into smaller files.')
    const rows = parseCsv(await file.text())
    if (rows.length < 2) return setReadError('The file has no data rows under the header.')
    setPreview(await previewMemberImport(rows))
  }

  const valid = preview?.results.filter((row) => row.errors.length === 0) ?? []
  const invalid = preview?.results.filter((row) => row.errors.length > 0) ?? []

  return (
    <div className="space-y-4">
      <Notice>
        Required columns: <strong>first_name, last_name, phone</strong>. Optional: {importColumns.filter((column) => !column.required).map((column) => column.label).join(', ')}. Dates as YYYY-MM-DD.
      </Notice>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 hover:bg-primary/90">
          <FileUp className="size-4" aria-hidden="true" />
          Choose CSV file
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={onFile} />
        </label>
        <Button variant="ghost" onClick={() => downloadText('member-import-template.csv', importTemplateCsv())}>
          <Download aria-hidden="true" /> Template
        </Button>
        {fileName && <span className="truncate text-sm text-muted-foreground">{fileName}</span>}
      </div>

      {readError && <Notice tone="danger">{readError}</Notice>}
      {preview && preview.missingColumns.length > 0 && (
        <Notice tone="danger" title="Missing required columns">
          {preview.missingColumns.join(', ')}. Check the header row matches the template.
        </Notice>
      )}

      {preview && preview.results.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2 text-sm" aria-live="polite">
            <StatusBadge tone="success">{formatNumber(valid.length)} ready</StatusBadge>
            {invalid.length > 0 && <StatusBadge tone="danger">{formatNumber(invalid.length)} with errors (skipped)</StatusBadge>}
          </div>
          <div className="max-h-64 overflow-y-auto rounded-lg border">
            <DataTable
              caption="Import preview"
              rows={preview.results}
              getRowKey={(row) => String(row.rowNumber)}
              columns={[
                { key: 'row', header: 'Row', cell: (row) => <span className="text-muted-foreground tabular-nums">{row.rowNumber}</span> },
                { key: 'name', header: 'Name', cell: (row) => `${row.values.firstName} ${row.values.lastName}`.trim() || '—' },
                { key: 'phone', header: 'Phone', hideBelow: 'sm', cell: (row) => row.values.phone || '—' },
                {
                  key: 'result',
                  header: 'Result',
                  className: 'whitespace-normal',
                  cell: (row) =>
                    row.errors.length ? (
                      <ul className="space-y-0.5 text-xs text-danger">
                        {row.errors.map((error) => (
                          <li key={error}>{error}</li>
                        ))}
                      </ul>
                    ) : (
                      <StatusBadge tone="success">{row.planId ? 'OK + plan' : 'OK'}</StatusBadge>
                    ),
                },
              ]}
            />
          </div>
        </>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button
          disabled={!valid.length || runImport.isBusy}
          onClick={async () => {
            if ((await runImport.run(valid)).ok) onDone()
          }}
        >
          {runImport.isBusy ? 'Importing…' : `Import ${valid.length || ''} ${valid.length === 1 ? 'member' : 'members'}`}
        </Button>
      </div>
    </div>
  )
}
