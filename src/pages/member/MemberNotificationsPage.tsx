import {
  Bell,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Megaphone,
  Pin,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import {
  AsyncView,
  Button,
  Card,
  EmptyState,
  Skeleton,
  Tabs,
} from "@/components/ui";
import { useCurrentMemberId } from "@/features/demo-portal";
import { MemberPageHeader } from "@/features/member-app";
import { useAction } from "@/hooks/useAction";
import { useAsync } from "@/hooks/useAsync";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import {
  getMemberInbox,
  markInboxRead,
  type InboxItem,
} from "@/services/member-portal";

type Filter = "all" | "announcement" | "updates";

const toneIcon = {
  info: Bell,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
};
const toneClass = {
  info: "bg-info/12 text-info",
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  danger: "bg-danger/12 text-danger",
};

/** In-app inbox: gym announcements plus updates about the member's own membership and payments. */
export function MemberNotificationsPage() {
  const memberId = useCurrentMemberId();
  const inbox = useAsync(() => getMemberInbox(memberId), [memberId]);
  const [filter, setFilter] = useState<Filter>("all");
  const markAll = useAction(markInboxRead, { success: "All caught up." });
  const unread = inbox.status === "success" ? inbox.data.unread : 0;

  return (
    <>
      <MemberPageHeader
        title="Notifications"
        back={{ to: "/member", label: "Home" }}
        description="Shown in this app only. Push and WhatsApp delivery are not connected."
        actions={
          <Button
            variant="secondary"
            disabled={unread === 0 || markAll.isBusy}
            onClick={() => markAll.run(memberId, "all")}
          >
            <CheckCheck aria-hidden="true" /> Mark all read
          </Button>
        }
      />
      <Tabs
        className="mb-4"
        label="Filter notifications"
        id="inbox-filter"
        value={filter}
        onChange={setFilter}
        items={[
          { value: "all", label: "All" },
          { value: "announcement", label: "Announcements" },
          { value: "updates", label: "My account" },
        ]}
      />
      <div
        role="tabpanel"
        id="inbox-filter-panel"
        aria-labelledby={`inbox-filter-${filter}`}
      >
        <AsyncView
          state={inbox}
          loading={<Skeleton className="h-96 rounded-2xl" />}
        >
          {({ items }) => {
            const shown = items
              .filter(
                (item) =>
                  filter === "all" ||
                  (filter === "announcement"
                    ? item.kind === "announcement"
                    : item.kind !== "announcement"),
              )
              .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
            return shown.length === 0 ? (
              <Card>
                <EmptyState icon={Bell} title="Nothing here yet" />
              </Card>
            ) : (
              <ul className="space-y-2">
                {shown.map((item) => (
                  <li key={item.id}>
                    <InboxRow item={item} memberId={memberId} />
                  </li>
                ))}
              </ul>
            );
          }}
        </AsyncView>
      </div>
    </>
  );
}

function InboxRow({ item, memberId }: { item: InboxItem; memberId: string }) {
  const mark = useAction(markInboxRead);
  const [expanded, setExpanded] = useState(false);
  const Icon =
    item.kind === "announcement"
      ? item.isPinned
        ? Pin
        : Megaphone
      : item.kind === "welcome"
        ? Sparkles
        : toneIcon[item.tone];

  const body = (
    <>
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-full",
          item.kind === "announcement"
            ? "bg-accent text-accent-foreground"
            : toneClass[item.tone],
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span
            className={cn("font-semibold", !item.read && "text-foreground")}
          >
            {item.title}
            {!item.read && <span className="sr-only"> (unread)</span>}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {formatDateTime(item.createdAt)}
          </span>
        </span>
        <span
          className={cn(
            "mt-0.5 block text-sm text-muted-foreground",
            !expanded && "line-clamp-2",
          )}
        >
          {item.body}
        </span>
      </span>
      {!item.read && (
        <span
          className="mt-2 size-2.5 shrink-0 rounded-full bg-primary"
          aria-hidden="true"
        />
      )}
      {item.href && (
        <ChevronRight
          className="mt-2 size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      )}
    </>
  );
  const classes = cn(
    "flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-colors hover:bg-muted/50",
    item.read ? "bg-card" : "border-primary/30 bg-primary/5",
  );
  return item.href ? (
    <Link
      to={item.href}
      className={classes}
      onClick={() => !item.read && mark.run(memberId, [item.id])}
    >
      {body}
    </Link>
  ) : (
    <button
      type="button"
      className={classes}
      aria-expanded={expanded}
      onClick={() => {
        setExpanded((value) => !value);
        // Opening an announcement marks it read.
        if (!item.read) void mark.run(memberId, [item.id]);
      }}
    >
      {body}
    </button>
  );
}
