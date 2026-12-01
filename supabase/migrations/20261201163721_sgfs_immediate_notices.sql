begin;

alter table private.sgfs_notices
  add column immediate boolean not null default false,
  alter column starts_at drop not null,
  alter column ends_at drop not null,
  add constraint sgfs_notices_schedule check (
    (immediate and starts_at is null and ends_at is null)
    or (not immediate and starts_at is not null and ends_at is not null)
  );

create or replace function public.sgfs_site_content() returns jsonb
language sql stable security definer set search_path='' as $$
  with eligible as (
    select n.* from private.sgfs_notices n where n.status='published'
      and (n.audience='all' or exists (
        select 1 from auth.sessions s join public.profiles p on p.id=s.user_id
        where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid()
          and p.disabled_at is null and (s.not_after is null or s.not_after>now())
      ))
  )
  select jsonb_build_object(
    'server_time',now(),
    'next_change',(select min(t.transition) from eligible n
      cross join lateral (values (n.starts_at),(n.ends_at)) t(transition)
      where not n.immediate and t.transition>now()),
    'notices',coalesce((
      select jsonb_agg(jsonb_build_object('id',n.id,'title',n.title,'message',n.message,
        'starts_at',n.starts_at,'ends_at',n.ends_at) order by n.created_at desc,n.id desc)
      from eligible n where n.immediate or (now()>=n.starts_at and now()<n.ends_at)
    ),'[]'::jsonb),
    'guidance',coalesce((select to_jsonb(g)-'singleton' from private.sgfs_site_guidance g),'{}'::jsonb)
  )
$$;

create or replace function public.sgfs_admin_panel(
  operation text, payload jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=private.sgfs_require_panel_admin();
  notice private.sgfs_notices;
  settings private.sgfs_site_guidance;
  event_action text;
  notice_id uuid:=(payload->>'id')::uuid;
  first_id bigint:=(payload->>'before_id')::bigint;
  from_time timestamptz:=((payload->>'from_time')::timestamp at time zone 'America/Sao_Paulo');
  until_time timestamptz:=((payload->>'until_time')::timestamp at time zone 'America/Sao_Paulo');
  action_filter text:=nullif(payload->>'action','');
  show_now boolean:=coalesce((payload->>'immediate')::boolean,false);
  start_time timestamptz;
  end_time timestamptz;
begin
  case operation
  when 'overview' then
    return jsonb_build_object('server_time',now(),'notices',coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id desc)
      from private.sgfs_notices n
    ),'[]'::jsonb),'guidance',coalesce((
      select to_jsonb(g)-'singleton' from private.sgfs_site_guidance g
    ),'{}'::jsonb));
  when 'history' then
    return jsonb_build_object('events',coalesce((
      select jsonb_agg(to_jsonb(e) order by e.occurred_at desc,e.id desc)
      from (
        select a.id::text as cursor,a.id,a.occurred_at,a.action,a.actor_id,p.full_name,
          a.entity_type,a.entity_id
        from public.audit_events a left join public.profiles p on p.id=a.actor_id
        where (from_time is null or a.occurred_at>=from_time)
          and (until_time is null or a.occurred_at<until_time)
          and (action_filter is null or a.action=action_filter)
          and (first_id is null or (a.occurred_at,a.id)<(
            select x.occurred_at,x.id from public.audit_events x where x.id=first_id
          ))
        order by a.occurred_at desc,a.id desc limit 21
      ) e
    ),'[]'::jsonb),'actions',coalesce((
      select jsonb_agg(x.action order by x.action) from (select distinct action from public.audit_events) x
    ),'[]'::jsonb));
  when 'save_guidance' then
    insert into private.sgfs_site_guidance(manual_url,support,guidance)
    values (btrim(coalesce(payload->>'manual_url','')),btrim(coalesce(payload->>'support','')),
      btrim(coalesce(payload->>'guidance','')))
    on conflict(singleton) do update set manual_url=excluded.manual_url,support=excluded.support,guidance=excluded.guidance
    returning * into settings;
    insert into public.audit_events(actor_id,actor_role,action,entity_type)
    values(actor,'administrador','sgfs_guidance_updated','sgfs_site_guidance');
    return to_jsonb(settings)-'singleton';
  when 'withdraw' then
    update private.sgfs_notices set status='withdrawn' where id=notice_id and status='published' returning * into notice;
    if not found then raise exception 'SGFS_NOTICE_NOT_PUBLISHED'; end if;
    event_action:='sgfs_notice_withdrawn';
  when 'save_notice' then
    if payload->>'status' not in ('draft','published') or payload->>'status' is null then
      raise exception 'SGFS_NOTICE_STATUS_INVALID';
    end if;
    if not show_now then
      start_time:=(payload->>'starts_at')::timestamp at time zone 'America/Sao_Paulo';
      end_time:=(payload->>'ends_at')::timestamp at time zone 'America/Sao_Paulo';
      if start_time is null or end_time is null or start_time>=end_time then
        raise exception 'SGFS_NOTICE_PERIOD_INVALID';
      end if;
      if payload->>'status'='published' and end_time<=now() then
        raise exception 'SGFS_NOTICE_PERIOD_EXPIRED';
      end if;
    end if;
    if notice_id is null then
      insert into private.sgfs_notices(title,message,starts_at,ends_at,audience,status,immediate)
      values(btrim(payload->>'title'),btrim(payload->>'message'),start_time,end_time,
        payload->>'audience',payload->>'status',show_now)
      returning * into notice;
      event_action:=case when notice.status='published' then 'sgfs_notice_published' else 'sgfs_notice_draft_saved' end;
    else
      select * into notice from private.sgfs_notices where id=notice_id for update;
      if not found or notice.status='withdrawn' or (notice.status='published' and payload->>'status'='draft') then
        raise exception 'SGFS_NOTICE_NOT_EDITABLE';
      end if;
      event_action:=case when notice.status='draft' and payload->>'status'='published'
        then 'sgfs_notice_published' else 'sgfs_notice_edited' end;
      update private.sgfs_notices set title=btrim(payload->>'title'),message=btrim(payload->>'message'),
        starts_at=start_time,ends_at=end_time,immediate=show_now,
        audience=payload->>'audience',status=payload->>'status'
      where id=notice_id returning * into notice;
    end if;
  else raise exception 'SGFS_PANEL_OPERATION_INVALID';
  end case;
  insert into public.audit_events(actor_id,actor_role,action,entity_type,entity_id)
  values(actor,'administrador',event_action,'sgfs_notice',notice.id);
  return to_jsonb(notice);
end;
$$;
commit;
