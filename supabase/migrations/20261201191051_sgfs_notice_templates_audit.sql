begin;

create table private.sgfs_notice_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  title text not null check (length(btrim(title)) between 1 and 120),
  message text not null check (length(btrim(message)) between 1 and 1000),
  archived_at timestamptz
);
create unique index sgfs_notice_templates_owner_name
  on private.sgfs_notice_templates (owner_id, lower(name)) where archived_at is null;
alter table private.sgfs_notice_templates enable row level security;
revoke all on private.sgfs_notice_templates from public,anon,authenticated;

create or replace function public.sgfs_site_content() returns jsonb
language sql stable security definer set search_path='' as $$
  with eligible as (
    select n.* from private.sgfs_notices n where n.status='published' and n.audience='all'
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
    ),'[]'::jsonb)
  )
$$;

create or replace function public.sgfs_admin_panel(
  operation text, payload jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=private.sgfs_require_panel_admin();
  notice private.sgfs_notices;
  template private.sgfs_notice_templates;
  event_action text;
  notice_id uuid:=(payload->>'id')::uuid;
  first_id bigint:=(payload->>'before_id')::bigint;
  from_time timestamptz:=((payload->>'from_time')::timestamp at time zone 'America/Sao_Paulo');
  until_time timestamptz:=((payload->>'until_time')::timestamp at time zone 'America/Sao_Paulo');
  action_filter text:=nullif(payload->>'action','');
  show_now boolean:=coalesce((payload->>'immediate')::boolean,false);
  history_scope text:=coalesce(payload->>'scope','operations');
  actor_filter text:=nullif(btrim(payload->>'author'),'');
  start_time timestamptz;
  end_time timestamptz;
begin
  case operation
  when 'overview' then
    return jsonb_build_object('server_time',now(),'notices',coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id desc)
      from private.sgfs_notices n
    ),'[]'::jsonb),'templates',coalesce((
      select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'title',t.title,'message',t.message)
        order by lower(t.name),t.id)
      from private.sgfs_notice_templates t where t.owner_id=actor and t.archived_at is null
    ),'[]'::jsonb));
  when 'history' then
    if history_scope not in ('operations','terms','all') or length(actor_filter)>120 then
      raise exception 'SGFS_AUDIT_FILTER_INVALID';
    end if;
    return jsonb_build_object('events',coalesce((
      select jsonb_agg(to_jsonb(e) order by e.occurred_at desc,e.event_id desc)
      from (
        select a.id::text as cursor,a.id as event_id,a.occurred_at,a.action,a.actor_id,a.actor_role,
          coalesce(a.actor_name_at_event,p.full_name) as full_name,
          a.entity_type,a.entity_id,a.affected_name,a.affected_names,
          unit.name as unit_name,location.name as location_name,
          coalesce(a.bond_registration_at_event,bond.registration) as registration,
          case when a.entity_type in ('sgfs_notice','sgfs_notice_template') then a.new_value->>'label' end as target_label,
          case when a.action='sgfs_terms_accepted' then a.new_value->>'document_version' end as document_version
        from public.audit_events a
        left join public.profiles p on p.id=a.actor_id
        left join public.cnes_units unit on unit.id=a.context_cnes_unit_id
        left join public.lotacoes location on location.id=a.context_lotacao_id
        left join public.employment_bonds bond on bond.id=a.context_bond_id
        where (from_time is null or a.occurred_at>=from_time)
          and (until_time is null or a.occurred_at<until_time)
          and (action_filter is null or a.action=action_filter)
          and case history_scope when 'terms' then a.action='sgfs_terms_accepted'
            when 'operations' then a.action<>'sgfs_terms_accepted' else true end
          and (actor_filter is null or strpos(lower(coalesce(a.actor_name_at_event,p.full_name,'')),lower(actor_filter))>0)
          and (first_id is null or (a.occurred_at,a.id)<(
            select x.occurred_at,x.id from public.audit_events x where x.id=first_id
          ))
        order by a.occurred_at desc,a.id desc limit 21
      ) e
    ),'[]'::jsonb),'actions',coalesce((
      select jsonb_agg(x.action order by x.action)
      from (select distinct a.action from public.audit_events a) x
    ),'[]'::jsonb));
  when 'save_template','archive_template' then
    if operation='archive_template' then
      update private.sgfs_notice_templates set archived_at=now()
        where id=notice_id and owner_id=actor and archived_at is null returning * into template;
      event_action:='sgfs_notice_template_archived';
    elsif notice_id is null then
      insert into private.sgfs_notice_templates(owner_id,name,title,message)
        values(actor,btrim(payload->>'name'),btrim(payload->>'title'),btrim(payload->>'message'))
        returning * into template;
      event_action:='sgfs_notice_template_created';
    else
      update private.sgfs_notice_templates set name=btrim(payload->>'name'),
        title=btrim(payload->>'title'),message=btrim(payload->>'message')
        where id=notice_id and owner_id=actor and archived_at is null returning * into template;
      event_action:='sgfs_notice_template_updated';
    end if;
    if not found then raise exception 'SGFS_TEMPLATE_NOT_AVAILABLE' using errcode='42501'; end if;
    insert into public.audit_events(actor_id,actor_role,action,entity_type,entity_id,new_value)
    values(actor,'administrador',event_action,'sgfs_notice_template',template.id,
      jsonb_build_object('label',template.name));
    return jsonb_build_object('id',template.id,'name',template.name,'title',template.title,'message',template.message);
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
        'all',payload->>'status',show_now)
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
        audience='all',status=payload->>'status'
      where id=notice_id returning * into notice;
    end if;
  else raise exception 'SGFS_PANEL_OPERATION_INVALID';
  end case;
  insert into public.audit_events(actor_id,actor_role,action,entity_type,entity_id,new_value)
  values(actor,'administrador',event_action,'sgfs_notice',notice.id,jsonb_build_object('label',notice.title));
  return to_jsonb(notice);
end;
$$;
commit;
