-- 2026-12-11 예약 발행 릴스의 댓글 DM 자동 등록
-- sns_publish_queue 행을 예약할 때 aff_dm_pending(queue_id, account, keywords, dm_message, note)에 DM 내용을 같이 넣어 두면
-- sns-publish가 발행해 media_id를 채우는 순간 트리거가 aff_dm_posts로 옮긴다 (발행 뒤 손으로 등록할 필요 없음)
create table if not exists public.aff_dm_pending (
  queue_id bigint primary key references public.sns_publish_queue(id) on delete cascade,
  account text not null references public.aff_dm_accounts(account),
  keywords text[] not null default '{}',
  dm_message text not null,
  note text,
  created_at timestamptz default now()
);
alter table public.aff_dm_pending enable row level security;

create or replace function public.aff_dm_pending_apply()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if new.media_id is not null and new.media_id is distinct from old.media_id then
    insert into aff_dm_posts(media_id, account, keywords, dm_message, note)
    select new.media_id, p.account, p.keywords, p.dm_message, p.note
      from aff_dm_pending p where p.queue_id = new.id
    on conflict (media_id) do nothing;
    delete from aff_dm_pending where queue_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.aff_dm_pending_apply() from public, anon, authenticated;

drop trigger if exists trg_aff_dm_pending on public.sns_publish_queue;
create trigger trg_aff_dm_pending after update of media_id on public.sns_publish_queue
for each row execute function public.aff_dm_pending_apply();
