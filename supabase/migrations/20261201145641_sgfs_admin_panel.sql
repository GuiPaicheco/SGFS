begin;

create table private.sgfs_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 120),
  message text not null check (length(btrim(message)) between 1 and 1000),
  starts_at timestamptz not null check (isfinite(starts_at)),
  ends_at timestamptz not null check (isfinite(ends_at) and ends_at > starts_at),
  audience text not null check (audience in ('all','authenticated')),
  status text not null default 'draft' check (status in ('draft','published','withdrawn')),
  created_at timestamptz not null default now()
);
create table private.sgfs_site_guidance (
  singleton boolean primary key default true check (singleton),
  manual_url text not null default '' check (length(manual_url)<=600 and (manual_url='' or manual_url ~ '^https://[^[:space:]]+$')),
  support text not null default '' check (length(support)<=200),
  guidance text not null default '' check (length(guidance)<=500)
);
alter table private.sgfs_notices enable row level security;
alter table private.sgfs_site_guidance enable row level security;
revoke all on private.sgfs_notices, private.sgfs_site_guidance from public,anon,authenticated;

create function private.sgfs_require_panel_admin() returns uuid
language plpgsql security invoker set search_path='' as $$
declare member uuid:=auth.uid(); requirements jsonb;
begin
  if member is null or not exists (
    select 1 from public.profiles p where p.id=member and p.disabled_at is null
      and not p.must_change_password and 'administrador'=any(p.roles)
      and p.institutional_cnes_unit_id is null
  ) then raise insufficient_privilege using message='SGFS_ADMIN_REQUIRED'; end if;
  requirements:=public.sgfs_session_requirements();
  if not coalesce((requirements->>'accepted')::boolean,false) then
    raise insufficient_privilege using message='SGFS_TERMS_REQUIRED';
  end if;
  return member;
end;
$$;
revoke all on function private.sgfs_require_panel_admin() from public,anon,authenticated;

create function public.sgfs_site_content() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'notices',coalesce((
      select jsonb_agg(jsonb_build_object('id',n.id,'title',n.title,'message',n.message,
        'starts_at',n.starts_at,'ends_at',n.ends_at) order by n.created_at desc,n.id desc)
      from private.sgfs_notices n
      where n.status='published' and now()>=n.starts_at and now()<n.ends_at
        and (n.audience='all' or exists (
          select 1 from auth.sessions s join public.profiles p on p.id=s.user_id
          where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid()
            and p.disabled_at is null and (s.not_after is null or s.not_after>now())
        ))
    ),'[]'::jsonb),
    'guidance',coalesce((select to_jsonb(g)-'singleton' from private.sgfs_site_guidance g),'{}'::jsonb)
  )
$$;

create function public.sgfs_admin_panel(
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
begin
  case operation
  when 'overview' then
    return jsonb_build_object('notices',coalesce((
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
    if notice_id is null then
      insert into private.sgfs_notices(title,message,starts_at,ends_at,audience,status)
      values(btrim(payload->>'title'),btrim(payload->>'message'),((payload->>'starts_at')::timestamp at time zone 'America/Sao_Paulo'),
        ((payload->>'ends_at')::timestamp at time zone 'America/Sao_Paulo'),payload->>'audience',payload->>'status')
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
        starts_at=((payload->>'starts_at')::timestamp at time zone 'America/Sao_Paulo'),ends_at=((payload->>'ends_at')::timestamp at time zone 'America/Sao_Paulo'),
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
revoke all on function public.sgfs_site_content(),public.sgfs_admin_panel(text,jsonb) from public,anon,authenticated;
grant execute on function public.sgfs_site_content() to anon,authenticated;
grant execute on function public.sgfs_admin_panel(text,jsonb) to authenticated;

commit;
