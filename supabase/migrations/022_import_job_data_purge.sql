-- Track only new, still-unmodified matches so job cleanup cannot remove prior data.
alter table public.match_import_jobs
  add column if not exists purge_tracking_enabled boolean not null default false,
  add column if not exists purged_at timestamptz;

alter table public.matches
  add column if not exists import_job_id uuid
    references public.match_import_jobs(id) on delete set null;

create index if not exists idx_matches_import_job_id
  on public.matches(import_job_id)
  where import_job_id is not null;

create or replace function public.clear_match_import_job_on_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (to_jsonb(new) - 'import_job_id' - 'updated_at' - 'stats_aggregated' - 'stats_aggregated_at')
    is distinct from
     (to_jsonb(old) - 'import_job_id' - 'updated_at' - 'stats_aggregated' - 'stats_aggregated_at') then
    new.import_job_id := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_matches_clear_import_job on public.matches;
create trigger trg_matches_clear_import_job
  before update on public.matches
  for each row execute function public.clear_match_import_job_on_update();

create or replace function public.purge_match_import_job_data(p_job_id uuid)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_tracking_enabled boolean;
  v_status text;
  v_purged_at timestamptz;
  v_deleted integer;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception using errcode = '42501', message = 'Admin access is required.';
  end if;

  select purge_tracking_enabled, status, purged_at
    into v_tracking_enabled, v_status, v_purged_at
    from public.match_import_jobs
    where id = p_job_id
    for update;

  if not found then
    raise exception 'Import job not found.';
  end if;
  if not v_tracking_enabled then
    raise exception 'This historical import job has no safe match attribution.';
  end if;
  if v_status in ('pending', 'running') then
    raise exception 'An active import job cannot be purged.';
  end if;
  if v_purged_at is not null then
    raise exception 'This import job has already been purged.';
  end if;

  delete from public.matches
    where import_job_id = p_job_id;
  get diagnostics v_deleted = row_count;

  if v_deleted > 0 then
    update public.match_import_jobs
      set purged_at = now()
      where id = p_job_id;
  end if;

  return v_deleted;
end;
$$;

revoke all on function public.purge_match_import_job_data(uuid) from public;
grant execute on function public.purge_match_import_job_data(uuid) to authenticated;
