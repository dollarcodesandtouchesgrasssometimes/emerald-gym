import { Bot, History, MessageSquarePlus, Send, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AsyncView, Button, Drawer, EmptyState, Notice, Skeleton, StatusBadge } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader } from '@/features/member-app'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'
import { assistantInfo, deleteConversation, listConversations, sendAssistantMessage, suggestedQuestions } from '@/services/assistant'
import type { AssistantConversation } from '@/types/fitness'

/**
 * Fitness assistant chat. Today every answer is a PREDEFINED DEMO answer chosen by
 * keywords (see services/assistant-demo.ts), and the screen says so on every reply.
 */
export function AssistantPage() {
  const memberId = useCurrentMemberId()
  const conversations = useAsync(() => listConversations(memberId), [memberId])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)

  return (
    <>
      <MemberPageHeader
        title="Fitness assistant"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowHistory(true)}>
              <History aria-hidden="true" /> History
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setActiveId(null)} aria-label="New conversation">
              <MessageSquarePlus aria-hidden="true" />
            </Button>
          </>
        }
      />
      {!assistantInfo.isLive && (
        <Notice tone="simulation" title="Demo answers, not AI">
          This assistant is not connected to an AI model. It picks predefined answers by keyword and can fill in numbers from your own logs. It gives general information only, never medical advice.
        </Notice>
      )}
      <AsyncView state={conversations} loading={<Skeleton className="mt-4 h-96 rounded-2xl" />}>
        {(list) => (
          <>
            <Chat key={activeId ?? 'new'} memberId={memberId} conversation={list.find((item) => item.id === activeId) ?? null} onCreated={setActiveId} />
            <HistoryDrawer open={showHistory} onClose={() => setShowHistory(false)} list={list} memberId={memberId} activeId={activeId} onOpen={(id) => {
              setActiveId(id)
              setShowHistory(false)
            }} onDeleted={(id) => id === activeId && setActiveId(null)} />
          </>
        )}
      </AsyncView>
    </>
  )
}

function Chat({ memberId, conversation, onCreated }: { memberId: string; conversation: AssistantConversation | null; onCreated: (id: string) => void }) {
  const [text, setText] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const send = useAction(sendAssistantMessage)
  const endRef = useRef<HTMLDivElement>(null)
  const messages = conversation?.messages ?? []

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [messages.length, pending])

  const ask = async (question: string) => {
    if (!question.trim() || send.isBusy) return
    setPending(question.trim())
    setText('')
    const result = await send.run(memberId, conversation?.id ?? null, question)
    setPending(null)
    if (!result.ok) setText(question)
    else if (!conversation) onCreated(result.value.id)
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void ask(text)
  }

  return (
    <div className="mt-4 flex min-h-[60dvh] flex-col rounded-2xl border bg-card">
      <div className="flex-1 space-y-3 overflow-y-auto p-4" role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && !pending && (
          <div className="space-y-4 py-4 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
              <Bot className="size-7" aria-hidden="true" />
            </span>
            <p className="font-semibold">Ask about workouts, meals, water, rest or your progress.</p>
            <ul className="flex flex-wrap justify-center gap-2">
              {suggestedQuestions.map((question) => (
                <li key={question}>
                  <button type="button" onClick={() => ask(question)} disabled={send.isBusy} className="rounded-full border bg-background px-3 py-2 text-sm hover:bg-muted/50">
                    {question}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((message) => (
          <Bubble key={message.id} role={message.role} text={message.text} isDemo={message.isDemo} />
        ))}
        {pending && (
          <>
            <Bubble role="user" text={pending} isDemo={false} />
            <p className="text-sm text-muted-foreground" role="status">Finding a demo answer…</p>
          </>
        )}
        <div ref={endRef} />
      </div>
      {messages.length > 0 && (
        <div className="flex gap-2 overflow-x-auto border-t px-3 py-2">
          {suggestedQuestions.slice(0, 4).map((question) => (
            <button key={question} type="button" onClick={() => ask(question)} disabled={send.isBusy} className="shrink-0 rounded-full border px-3 py-1.5 text-xs hover:bg-muted/50">
              {question}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={onSubmit} className="flex items-end gap-2 border-t p-3">
        <label className="flex-1">
          <span className="sr-only">Your question</span>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void ask(text)
              }
            }}
            rows={1}
            maxLength={500}
            placeholder="Ask a question…"
            className="max-h-32 min-h-11 w-full resize-none rounded-xl border bg-background px-3 py-2.5 text-sm"
          />
        </label>
        <Button type="submit" size="icon" className="size-11" aria-label="Send" disabled={!text.trim() || send.isBusy}>
          <Send aria-hidden="true" />
        </Button>
      </form>
    </div>
  )
}

function Bubble({ role, text, isDemo }: { role: 'user' | 'assistant'; text: string; isDemo: boolean }) {
  const mine = role === 'user'
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm', mine ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm bg-muted')}>
        <span className="sr-only">{mine ? 'You:' : 'Assistant:'}</span>
        <p className="whitespace-pre-line">{text}</p>
        {!mine && isDemo && (
          <p className="mt-2">
            <StatusBadge tone="info">Predefined demo answer</StatusBadge>
          </p>
        )}
      </div>
    </div>
  )
}

function HistoryDrawer({ open, onClose, list, memberId, activeId, onOpen, onDeleted }: { open: boolean; onClose: () => void; list: AssistantConversation[]; memberId: string; activeId: string | null; onOpen: (id: string) => void; onDeleted: (id: string) => void }) {
  const remove = useAction(deleteConversation, { success: 'Conversation deleted.' })
  return (
    <Drawer open={open} onClose={onClose} title="Conversations">
      {list.length === 0 ? (
        <EmptyState icon={History} title="No conversations yet" className="py-8" />
      ) : (
        <ul className="divide-y rounded-xl border">
          {list.map((item) => (
            <li key={item.id} className="flex items-center gap-1 pr-1">
              <button type="button" onClick={() => onOpen(item.id)} aria-current={item.id === activeId ? 'true' : undefined} className={cn('min-w-0 flex-1 px-3 py-2.5 text-left hover:bg-muted/50', item.id === activeId && 'bg-muted/60')}>
                <span className="block truncate font-medium">{item.title}</span>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(item.updatedAt)} · {item.messages.length / 2} {item.messages.length === 2 ? 'question' : 'questions'}
                </span>
              </button>
              <Button variant="ghost" size="icon" aria-label={`Delete conversation “${item.title}”`} disabled={remove.isBusy} onClick={async () => {
                if ((await remove.run(memberId, item.id)).ok) onDeleted(item.id)
              }}>
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  )
}
