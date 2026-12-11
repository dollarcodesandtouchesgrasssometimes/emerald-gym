-- Emerald Gym 12: assistant conversations (member-private).
-- Today every answer is a predefined demonstration (is_demo = true, provider 'demo').
-- A real AI provider must run server-side (Edge Function) behind the `aiAssistant` flag;
-- it would insert assistant messages with the service role.

create table public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid not null default private.auth_member_id(),
  title text not null default 'New conversation' check (length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, id),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index assistant_conversations_member_idx on public.assistant_conversations (member_id, updated_at desc);

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default private.auth_member_id(),
  conversation_id uuid not null,
  role public.assistant_role not null,
  text text not null check (length(text) between 1 and 8000),
  is_demo boolean not null default true,
  provider text not null default 'demo' check (length(provider) <= 40),
  created_at timestamptz not null default now(),
  foreign key (member_id, conversation_id) references public.assistant_conversations (member_id, id) on delete cascade
);
create index assistant_messages_conversation_idx on public.assistant_messages (conversation_id, created_at);

create trigger assistant_conversations_updated_at before update on public.assistant_conversations for each row execute function private.set_updated_at();

alter table public.assistant_conversations enable row level security;
alter table public.assistant_messages enable row level security;

create policy "member manages own conversations" on public.assistant_conversations
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));

create policy "member reads own messages" on public.assistant_messages
  for select to authenticated using (member_id = (select private.auth_member_id()));
create policy "member deletes own messages" on public.assistant_messages
  for delete to authenticated using (member_id = (select private.auth_member_id()));
-- Members write their own questions. From the app, 'assistant' rows may only be demo
-- answers, so nothing written client-side can pose as a real model's answer.
create policy "member writes own messages" on public.assistant_messages
  for insert to authenticated
  with check (member_id = (select private.auth_member_id())
              and (role = 'user' or (is_demo and provider = 'demo')));
