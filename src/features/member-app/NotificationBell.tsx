import { Bell } from 'lucide-react'
import { NavLink } from 'react-router'
import { useCurrentMemberId } from '@/features/demo-portal'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { getMemberInbox } from '@/services/member-portal'

/** Header bell with the unread count; opens the notification inbox. */
export function NotificationBell() {
  const memberId = useCurrentMemberId()
  const inbox = useAsync(() => getMemberInbox(memberId), [memberId])
  const unread = inbox.status === 'success' ? inbox.data.unread : 0
  return (
    <NavLink
      to="/member/notifications"
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      className={({ isActive }) => cn('relative grid size-10 place-items-center pointer-coarse:size-11 rounded-full hover:bg-muted', isActive ? 'text-primary' : 'text-foreground')}
    >
      <Bell className="size-5" aria-hidden="true" />
      {unread > 0 && (
        <span className="absolute top-1 right-1 grid min-w-4.5 place-items-center rounded-full bg-danger px-1 text-[0.65rem] leading-4.5 font-bold text-danger-foreground motion-safe:animate-pop" aria-hidden="true">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </NavLink>
  )
}
