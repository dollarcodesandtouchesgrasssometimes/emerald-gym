import { Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import {
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  Dialog,
  Drawer,
  EmptyState,
  ErrorState,
  Input,
  LineChart,
  LoadingState,
  PageHeader,
  ProgressBar,
  ProgressRing,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui'
import { MembershipStatusBadge } from '@/features/memberships'
import { ThemeToggle } from '@/features/theme'
import { formatMoney, money } from '@/lib/format'
import { useSettings } from '@/store/settings'

/**
 * DEVELOPMENT ONLY (/dev/components). A living catalogue of the UI kit for manual
 * testing: keyboard, themes, screen sizes and every state. Not included in production.
 */
export function ComponentsPage() {
  const { regional: business } = useSettings()
  const [isDialogOpen, setDialogOpen] = useState(false)
  const [drawerSide, setDrawerSide] = useState<'left' | 'right' | 'bottom' | null>(null)
  const [name, setName] = useState('')

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageHeader title="UI components" description={`Development catalogue · ${business.locale} · ${business.currency} · ${business.timeZone}`} actions={<ThemeToggle />} />

      <div className="space-y-6">
        <Section title="Buttons">
          <div className="flex flex-wrap gap-2">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">
              <Trash2 aria-hidden="true" /> Delete
            </Button>
            <Button size="sm">Small</Button>
            <Button size="lg">Large</Button>
            <Button size="icon" aria-label="Add">
              <Plus aria-hidden="true" />
            </Button>
            <Button disabled>Disabled</Button>
          </div>
        </Section>

        <Section title="Inputs">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Member name" placeholder="e.g. Ananya Iyer" value={name} onChange={(event) => setName(event.target.value)} hint="As printed on the membership card." />
            <Input label="Phone" defaultValue="98860" error="Enter a 10-digit mobile number." />
          </div>
        </Section>

        <Section title="Dialog and drawers">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setDialogOpen(true)}>Open dialog</Button>
            <Button variant="secondary" onClick={() => setDrawerSide('right')}>Right drawer</Button>
            <Button variant="secondary" onClick={() => setDrawerSide('left')}>Left drawer</Button>
            <Button variant="secondary" onClick={() => setDrawerSide('bottom')}>Bottom sheet</Button>
          </div>
          <Dialog
            open={isDialogOpen}
            onClose={() => setDialogOpen(false)}
            title="Cancel membership?"
            description="This is a demo dialog. Nothing will be changed."
            footer={
              <>
                <Button variant="secondary" onClick={() => setDialogOpen(false)}>Keep</Button>
                <Button variant="danger" onClick={() => setDialogOpen(false)}>Cancel membership</Button>
              </>
            }
          >
            <Input label="Reason (optional)" />
          </Dialog>
          <Drawer open={drawerSide !== null} onClose={() => setDrawerSide(null)} title="Drawer" side={drawerSide ?? 'right'}>
            <p className="text-sm text-muted-foreground">Press Esc, click outside, or use the close button.</p>
          </Drawer>
        </Section>

        <Section title="Status indicators">
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone="neutral">Neutral</StatusBadge>
            <StatusBadge tone="success">Success</StatusBadge>
            <StatusBadge tone="warning">Warning</StatusBadge>
            <StatusBadge tone="danger">Danger</StatusBadge>
            <StatusBadge tone="info">Info</StatusBadge>
            <MembershipStatusBadge status="expiring" />
            <MembershipStatusBadge status={null} />
          </div>
        </Section>

        <Section title="Stats and charts">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Revenue" value={formatMoney(money(125000))} hint="Formatted with business locale" />
            <StatCard label="Compact" value={formatMoney(money(1250000), { compact: true })} hint="Compact notation" />
            <StatCard label="USD example" value={formatMoney(money(1999.5, 'USD'))} hint="Any ISO currency" />
          </div>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <BarChart
              summary="Example two-series bar chart"
              data={['Jul', 'Aug', 'Sep', 'Oct'].map((label, index) => ({ label, values: { a: 4 + index * 2, b: 6 - index } }))}
              series={[
                { key: 'a', label: 'Series A', colorClass: 'bg-chart-1' },
                { key: 'b', label: 'Series B', colorClass: 'bg-chart-2' },
              ]}
              formatValue={String}
            />
            <div className="space-y-6">
              <LineChart summary="Example trend" points={[5, 7, 6, 9, 8, 11].map((value, index) => ({ label: `W${index + 1}`, value }))} formatValue={String} />
              <div className="flex items-center gap-6">
                <ProgressRing value={1200} max={1800} label="Example ring">
                  <span className="font-bold">67%</span>
                </ProgressRing>
                <div className="flex-1">
                  <ProgressBar value={60} max={100} label="Example bar" />
                </div>
              </div>
            </div>
          </div>
        </Section>

        <Section title="Table">
          <DataTable
            caption="Example table"
            rows={[
              { id: '1', name: 'Ananya Iyer', plan: 'Quarterly', amount: money(6500) },
              { id: '2', name: 'Rohan Mehta', plan: 'Annual', amount: money(21000) },
            ]}
            getRowKey={(row) => row.id}
            columns={[
              { key: 'name', header: 'Name', cell: (row) => row.name },
              { key: 'plan', header: 'Plan', hideBelow: 'sm', cell: (row) => row.plan },
              { key: 'amount', header: 'Amount', align: 'right', cell: (row) => formatMoney(row.amount) },
            ]}
          />
        </Section>

        <Section title="States">
          <div className="grid gap-4 md:grid-cols-3">
            <Card><LoadingState /></Card>
            <Card><EmptyState title="No members yet" description="Add your first member to get started." action={<Button size="sm">Add member</Button>} /></Card>
            <Card><ErrorState onRetry={() => undefined} /></Card>
          </div>
          <div className="mt-4 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardContent>{children}</CardContent>
    </Card>
  )
}
