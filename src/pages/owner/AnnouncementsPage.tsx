import { Bell, Eye, Megaphone, MessageCircle, Pencil, Pin, Plus, Smartphone, Trash2, Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  AsyncView,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Drawer,
  EmptyState,
  FieldGroup,
  Input,
  Notice,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/ui'
import { notificationChannelConnection, notificationChannelLabels } from '@/config/business'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { formatDateTime, formatNumber } from '@/lib/format'
import {
  audienceLabels,
  deleteAnnouncement,
  getAudienceSizes,
  listAnnouncements,
  saveAnnouncement,
  unpublishAnnouncement,
  type AnnouncementInput,
} from '@/services/messaging'
import { useSettings } from '@/store/settings'
import type { Announcement, AnnouncementAudience, NotificationChannel } from '@/types/gym'
import { ChannelStatusBadge, DeliveryLog } from '@/features/messaging'

type Filter = 'all' | 'published' | 'draft'
const CHANNELS: NotificationChannel[] = ['in_app', 'push', 'whatsapp']
const channelIcons = { in_app: Bell, push: Smartphone, whatsapp: MessageCircle }

/** Create drafts, choose an audience and channels, preview, then publish (simulated delivery). */
export function AnnouncementsPage() {
  const [filter, setFilter] = useState<Filter>('all')
  const announcements = useAsync(() => listAnnouncements({ publishedOnly: false }))
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Announcement | null>(null)
  const [unpublishing, setUnpublishing] = useState<Announcement | null>(null)
  const remove = useAction(deleteAnnouncement, { success: 'Announcement deleted.' })
  const unpublish = useAction(unpublishAnnouncement, { success: 'Moved back to drafts. Members no longer see it in the app.' })

  return (
    <>
      <PageHeader
        title="Announcements"
        description="Notices for your members. Delivery outside the app is simulated until messaging is connected."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" /> New announcement
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div>
          <AsyncView state={announcements} loading={<Skeleton className="h-96 rounded-xl" />}>
            {(rows) => {
              const counts = { all: rows.length, published: rows.filter((row) => row.status === 'published').length, draft: rows.filter((row) => row.status === 'draft').length }
              const visible = rows.filter((row) => filter === 'all' || row.status === filter)
              return (
                <>
                  <Tabs id="announcement-filter" label="Announcement status" value={filter} onChange={setFilter} className="mb-4" items={[{ value: 'all', label: 'All', count: counts.all }, { value: 'published', label: 'Published', count: counts.published }, { value: 'draft', label: 'Drafts', count: counts.draft }]} />
                  <div role="tabpanel" id="announcement-filter-panel" aria-labelledby={`announcement-filter-${filter}`}>
                    {visible.length === 0 ? (
                      <Card>
                        <EmptyState icon={Megaphone} title={filter === 'draft' ? 'No drafts' : 'No announcements'} action={<Button onClick={() => setEditing('new')}>New announcement</Button>} />
                      </Card>
                    ) : (
                      <ul className="space-y-3">
                        {visible.map((announcement) => (
                          <li key={announcement.id}>
                            <Card className="p-5">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <h2 className="flex items-center gap-2 font-semibold">
                                    {announcement.isPinned && <Pin className="size-4 text-primary" aria-label="Pinned" />}
                                    {announcement.title}
                                  </h2>
                                  <p className="mt-0.5 text-sm text-muted-foreground">
                                    {audienceLabels[announcement.audience]} · {announcement.publishedAt ? `Published ${formatDateTime(announcement.publishedAt)}` : `Draft saved ${formatDateTime(announcement.createdAt)}`}
                                  </p>
                                </div>
                                <StatusBadge tone={announcement.status === 'published' ? 'success' : 'neutral'}>{announcement.status === 'published' ? 'Published' : 'Draft'}</StatusBadge>
                              </div>
                              <p className="mt-3 text-sm">{announcement.body}</p>
                              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap gap-2">
                                  {announcement.channels.map((channel) => <ChannelStatusBadge key={channel} channel={channel} />)}
                                </div>
                                <div className="flex gap-1">
                                  {announcement.status === 'draft' ? (
                                    <Button variant="ghost" size="sm" onClick={() => setEditing(announcement)}>
                                      <Pencil aria-hidden="true" /> Edit
                                    </Button>
                                  ) : (
                                    <Button variant="ghost" size="sm" onClick={() => setUnpublishing(announcement)}>
                                      <Undo2 aria-hidden="true" /> Unpublish
                                    </Button>
                                  )}
                                  <Button variant="ghost" size="icon" onClick={() => setDeleting(announcement)} aria-label={`Delete ${announcement.title}`} className="hover:text-danger">
                                    <Trash2 aria-hidden="true" />
                                  </Button>
                                </div>
                              </div>
                            </Card>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )
            }}
          </AsyncView>
        </div>
        <DeliveryLog />
      </div>

      <Drawer width="lg" open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'New announcement' : 'Edit draft'}>
        {editing !== null && <AnnouncementForm announcement={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Drawer>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        tone="danger"
        title="Delete this announcement?"
        description={deleting?.status === 'published' ? 'It disappears from the member app. Messages already delivered cannot be recalled.' : 'The draft will be removed.'}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleting || !(await remove.run(deleting.id)).ok) throw new Error('Not deleted')
        }}
      />
      <ConfirmDialog
        open={unpublishing !== null}
        onClose={() => setUnpublishing(null)}
        title="Move back to drafts?"
        description="Members stop seeing it in the app. Messages already delivered on other channels cannot be recalled."
        confirmLabel="Unpublish"
        onConfirm={async () => {
          if (!unpublishing || !(await unpublish.run(unpublishing.id)).ok) throw new Error('Not saved')
        }}
      />
    </>
  )
}

function AnnouncementForm({ announcement, onDone }: { announcement: Announcement | null; onDone: () => void }) {
  const settings = useSettings()
  const sizes = useAsync(getAudienceSizes)
  const [values, setValues] = useState<AnnouncementInput>({
    title: announcement?.title ?? '',
    body: announcement?.body ?? '',
    audience: announcement?.audience ?? 'all',
    channels: announcement?.channels ?? ['in_app'],
    isPinned: announcement?.isPinned ?? false,
  })
  const [confirmPublish, setConfirmPublish] = useState(false)
  const save = useAction((input: AnnouncementInput, publish: boolean) => saveAnnouncement(input, { publish, announcementId: announcement?.id }), {
    success: ({ announcement: saved, deliveries }) =>
      saved.status === 'published'
        ? `Published. In-app: visible to members. ${deliveries.filter((item) => item.status !== 'simulated').map((item) => `${notificationChannelLabels[item.channel]}: ${item.status === 'disabled' ? 'channel turned off, nothing sent' : 'not connected, nothing sent'}`).join('. ')}`.trim()
        : 'Draft saved.',
  })
  const errors = save.fieldErrors
  const recipients = sizes.status === 'success' ? sizes.data[values.audience] : null
  const toggleChannel = (channel: NotificationChannel) => setValues((current) => ({ ...current, channels: current.channels.includes(channel) ? current.channels.filter((item) => item !== channel) : [...current.channels, channel] }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if ((await save.run(values, false)).ok) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Input label="Title" required maxLength={80} value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} error={errors.title} />
      <Textarea label="Message" required rows={5} maxLength={1000} value={values.body} onChange={(event) => setValues({ ...values, body: event.target.value })} error={errors.body} hint={`${values.body.length} / 1,000 characters`} />
      <Select
        label="Audience"
        value={values.audience}
        onChange={(event) => setValues({ ...values, audience: event.target.value as AnnouncementAudience })}
        options={(Object.keys(audienceLabels) as AnnouncementAudience[]).map((value) => ({ value, label: `${audienceLabels[value]}${sizes.status === 'success' ? ` (${formatNumber(sizes.data[value])})` : ''}` }))}
        hint={recipients !== null ? `Reaches ${formatNumber(recipients)} people today.` : undefined}
      />
      <FieldGroup legend="Channels" description="Only in-app works in this demo. Other channels are recorded as “not connected” and nothing is sent.">
        {errors.channels && <p className="text-sm text-danger">{errors.channels}</p>}
        {CHANNELS.map((channel) => (
          <Checkbox
            key={channel}
            checked={values.channels.includes(channel)}
            onChange={() => toggleChannel(channel)}
            label={notificationChannelLabels[channel]}
            description={!settings.notifications.enabledChannels[channel] ? 'Turned off in Settings → Notifications.' : notificationChannelConnection[channel] === 'not_connected' ? 'Integration not connected (needs a backend).' : 'Shown in the member app (simulated in this demo).'}
          />
        ))}
      </FieldGroup>
      <Checkbox checked={values.isPinned} onChange={(event) => setValues({ ...values, isPinned: event.target.checked })} label="Pin to the top of the member home screen" />

      <section aria-labelledby="preview-heading" className="space-y-2">
        <h3 id="preview-heading" className="flex items-center gap-2 text-sm font-semibold">
          <Eye className="size-4" aria-hidden="true" /> Preview
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {values.channels.map((channel) => {
            const Icon = channelIcons[channel]
            return (
              <div key={channel} className="rounded-xl border bg-background p-3 text-sm">
                <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Icon className="size-3.5" aria-hidden="true" /> {notificationChannelLabels[channel]}
                </p>
                {channel === 'whatsapp' ? (
                  <p className="rounded-lg bg-success/12 p-2.5 whitespace-pre-wrap">*{values.title || 'Title'}*{'\n'}{values.body || 'Your message'}{'\n'}— {settings.profile.displayName}</p>
                ) : (
                  <>
                    <p className="font-semibold">{values.title || 'Title'}</p>
                    <p className={channel === 'push' ? 'line-clamp-2 text-muted-foreground' : 'text-muted-foreground'}>{values.body || 'Your message'}</p>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="secondary" disabled={save.isBusy}>Save draft</Button>
        <Button disabled={save.isBusy} onClick={() => setConfirmPublish(true)}>Publish…</Button>
      </div>
      <ConfirmDialog
        open={confirmPublish}
        onClose={() => setConfirmPublish(false)}
        title="Publish this announcement?"
        description={`It goes to ${audienceLabels[values.audience].toLowerCase()}${recipients !== null ? ` (${formatNumber(recipients)} people)` : ''}.`}
        confirmLabel="Publish"
        onConfirm={async () => {
          const result = await save.run(values, true)
          if (!result.ok) throw new Error('Not published')
          onDone()
        }}
      >
        <Notice tone="simulation">In-app delivery is simulated in this demo. Push and WhatsApp are not connected, so nothing is sent on those channels.</Notice>
      </ConfirmDialog>
    </form>
  )
}
