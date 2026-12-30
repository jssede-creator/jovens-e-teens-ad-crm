-- Atividades fixas (etapa 2 do alerta pastoral de ausência).
--
-- Atividade fixa é o "evento que se repete" de cada congregação: oração de
-- terça, ensaio do louvor, célula. Tem tipo, dia e horário, responsáveis
-- (recebem os alertas e têm a presença contada) e integrantes. A chamada de
-- cada encontro alimenta o mesmo alerta de faltas seguidas da EBD e o
-- Acompanhamento.
--
-- Permissões novas: "atividades" (ver) e "atividades_gerenciar" (criar e
-- editar). Os responsáveis de uma atividade veem, fazem a chamada e cuidam dos
-- integrantes dela mesmo sem essas permissões.
--
-- Depende de 20261229190000_alerta_ausencia.sql. Pode rodar mais de uma vez.

-- 1. Permissões ---------------------------------------------------------------------
alter table public.module_access drop constraint if exists module_access_module_key_check;
alter table public.module_access add constraint module_access_module_key_check
  check (module_key in (
    'membros','membros_gerenciar',
    'congregacoes','congregacoes_gerenciar',
    'ebd','ebd_chamada','ebd_turmas',
    'atividades','atividades_gerenciar',
    'calendario',
    'papo_reto','papo_reto_gerenciar',
    'projetos','projetos_gerenciar',
    'arquivos','arquivos_gerenciar',
    'eventos','eventos_gerenciar',
    'analytics',
    'anotacoes_pastorais',
    'suporte',
    'configuracoes'
  ));

insert into public.papel_permissoes (papel_id, module_key)
select p.id, m.module_key
  from public.papeis p
 cross join (values ('atividades'), ('atividades_gerenciar')) as m(module_key)
 where p.nome in ('Administrador', 'Liderança')
on conflict do nothing;

-- 2. Tabelas ------------------------------------------------------------------------
create table if not exists public.atividade_tipos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) > 0),
  faltas_para_alerta integer not null default 3 check (faltas_para_alerta between 1 and 20),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.atividade_tipos (nome) values ('Oração'), ('Ensaio'), ('Célula')
on conflict (nome) do nothing;

create table if not exists public.atividades (
  id uuid primary key default gen_random_uuid(),
  tipo_id uuid not null references public.atividade_tipos(id),
  nome text not null check (length(trim(nome)) > 0),
  congregacao_id uuid not null references public.congregacoes(id),
  dia_semana smallint not null check (dia_semana between 0 and 6),
  hora_inicio time not null,
  hora_fim time not null check (hora_fim > hora_inicio),
  local text,
  descricao text,
  -- Nulo: usa o número do tipo.
  faltas_para_alerta integer check (faltas_para_alerta between 1 and 20),
  ativa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists atividades_congregacao_idx on public.atividades (congregacao_id);

create table if not exists public.atividade_responsaveis (
  atividade_id uuid not null references public.atividades(id) on delete cascade,
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (atividade_id, cadastro_id)
);

create table if not exists public.atividade_integrantes (
  atividade_id uuid not null references public.atividades(id) on delete cascade,
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (atividade_id, cadastro_id)
);
create index if not exists atividade_integrantes_cadastro_idx
  on public.atividade_integrantes (cadastro_id);

create table if not exists public.atividade_encontros (
  id uuid primary key default gen_random_uuid(),
  atividade_id uuid not null references public.atividades(id) on delete cascade,
  data date not null,
  observacao text,
  created_at timestamptz not null default now(),
  unique (atividade_id, data)
);

create table if not exists public.atividade_presencas (
  id uuid primary key default gen_random_uuid(),
  encontro_id uuid not null references public.atividade_encontros(id) on delete cascade,
  atividade_id uuid not null references public.atividades(id) on delete cascade,
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  data date not null,
  presente boolean not null,
  papel text not null default 'integrante' check (papel in ('integrante', 'responsavel')),
  created_at timestamptz not null default now(),
  unique (encontro_id, cadastro_id)
);
create index if not exists atividade_presencas_pessoa_idx
  on public.atividade_presencas (atividade_id, cadastro_id, data desc);

drop trigger if exists atividades_touch on public.atividades;
create trigger atividades_touch before update on public.atividades
  for each row execute function public.touch_updated_at();

-- 3. Quem pode o quê -------------------------------------------------------------------
create or replace function public.eh_responsavel_da_atividade(_atividade_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.atividade_responsaveis r
      join public.cadastros c on c.id = r.cadastro_id
     where r.atividade_id = _atividade_id and c.user_id = auth.uid()
  )
$$;

create or replace function public.pode_ver_atividade(_atividade_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_module_access(auth.uid(), 'atividades')
      or public.eh_responsavel_da_atividade(_atividade_id)
$$;

create or replace function public.pode_chamada_atividade(_atividade_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_module_access(auth.uid(), 'atividades_gerenciar')
      or public.eh_responsavel_da_atividade(_atividade_id)
$$;

revoke all on function public.eh_responsavel_da_atividade(uuid) from public, anon;
revoke all on function public.pode_ver_atividade(uuid) from public, anon;
revoke all on function public.pode_chamada_atividade(uuid) from public, anon;
grant execute on function public.eh_responsavel_da_atividade(uuid) to authenticated, service_role;
grant execute on function public.pode_ver_atividade(uuid) to authenticated, service_role;
grant execute on function public.pode_chamada_atividade(uuid) to authenticated, service_role;

-- 4. Acesso às tabelas ---------------------------------------------------------------------
grant select, insert, update, delete on public.atividade_tipos to authenticated;
grant select, insert, update, delete on public.atividades to authenticated;
grant select, insert, delete on public.atividade_responsaveis to authenticated;
grant select, insert, delete on public.atividade_integrantes to authenticated;
grant select on public.atividade_encontros to authenticated;
grant select on public.atividade_presencas to authenticated;
grant all on public.atividade_tipos, public.atividades, public.atividade_responsaveis,
  public.atividade_integrantes, public.atividade_encontros, public.atividade_presencas
  to service_role;

alter table public.atividade_tipos enable row level security;
alter table public.atividades enable row level security;
alter table public.atividade_responsaveis enable row level security;
alter table public.atividade_integrantes enable row level security;
alter table public.atividade_encontros enable row level security;
alter table public.atividade_presencas enable row level security;

-- Tipos: lista simples, qualquer conta lê; só quem gerencia muda.
drop policy if exists "atividade_tipos_read" on public.atividade_tipos;
create policy "atividade_tipos_read" on public.atividade_tipos
  for select to authenticated using (true);
drop policy if exists "atividade_tipos_write" on public.atividade_tipos;
create policy "atividade_tipos_write" on public.atividade_tipos
  for all to authenticated
  using (public.has_module_access(auth.uid(), 'atividades_gerenciar'))
  with check (public.has_module_access(auth.uid(), 'atividades_gerenciar'));

drop policy if exists "atividades_read" on public.atividades;
create policy "atividades_read" on public.atividades
  for select to authenticated using (public.pode_ver_atividade(id));
drop policy if exists "atividades_write" on public.atividades;
create policy "atividades_write" on public.atividades
  for all to authenticated
  using (public.has_module_access(auth.uid(), 'atividades_gerenciar'))
  with check (public.has_module_access(auth.uid(), 'atividades_gerenciar'));

drop policy if exists "atividade_responsaveis_read" on public.atividade_responsaveis;
create policy "atividade_responsaveis_read" on public.atividade_responsaveis
  for select to authenticated using (public.pode_ver_atividade(atividade_id));
drop policy if exists "atividade_responsaveis_insert" on public.atividade_responsaveis;
create policy "atividade_responsaveis_insert" on public.atividade_responsaveis
  for insert to authenticated
  with check (public.has_module_access(auth.uid(), 'atividades_gerenciar'));
drop policy if exists "atividade_responsaveis_delete" on public.atividade_responsaveis;
create policy "atividade_responsaveis_delete" on public.atividade_responsaveis
  for delete to authenticated
  using (public.has_module_access(auth.uid(), 'atividades_gerenciar'));

-- Integrantes: quem gerencia ou os responsáveis da atividade.
drop policy if exists "atividade_integrantes_read" on public.atividade_integrantes;
create policy "atividade_integrantes_read" on public.atividade_integrantes
  for select to authenticated using (public.pode_ver_atividade(atividade_id));
drop policy if exists "atividade_integrantes_insert" on public.atividade_integrantes;
create policy "atividade_integrantes_insert" on public.atividade_integrantes
  for insert to authenticated with check (public.pode_chamada_atividade(atividade_id));
drop policy if exists "atividade_integrantes_delete" on public.atividade_integrantes;
create policy "atividade_integrantes_delete" on public.atividade_integrantes
  for delete to authenticated using (public.pode_chamada_atividade(atividade_id));

-- Encontros e presenças: leitura direta; gravação pela função de chamada.
drop policy if exists "atividade_encontros_read" on public.atividade_encontros;
create policy "atividade_encontros_read" on public.atividade_encontros
  for select to authenticated using (public.pode_ver_atividade(atividade_id));
drop policy if exists "atividade_presencas_read" on public.atividade_presencas;
create policy "atividade_presencas_read" on public.atividade_presencas
  for select to authenticated using (public.pode_ver_atividade(atividade_id));

-- 5. Chamada de um encontro -------------------------------------------------------------
-- _presencas: [{"cadastro_id": "...", "presente": true}, ...]. O papel
-- (responsável ou integrante) vem do cadastro da atividade.
create or replace function public.atividade_salvar_chamada(
  _atividade_id uuid,
  _data date,
  _presencas jsonb,
  _observacao text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  encontro uuid;
begin
  if not public.pode_chamada_atividade(_atividade_id) then
    raise exception 'Só quem gerencia atividades ou os responsáveis fazem a chamada.'
      using errcode = '42501';
  end if;

  insert into public.atividade_encontros (atividade_id, data, observacao)
  values (_atividade_id, _data, nullif(trim(coalesce(_observacao, '')), ''))
  on conflict (atividade_id, data)
    do update set observacao = excluded.observacao
  returning id into encontro;

  insert into public.atividade_presencas (encontro_id, atividade_id, cadastro_id, data, presente, papel)
  select encontro, _atividade_id, (p ->> 'cadastro_id')::uuid, _data,
         coalesce((p ->> 'presente')::boolean, true),
         case when exists (
           select 1 from public.atividade_responsaveis r
            where r.atividade_id = _atividade_id and r.cadastro_id = (p ->> 'cadastro_id')::uuid
         ) then 'responsavel' else 'integrante' end
    from jsonb_array_elements(coalesce(_presencas, '[]'::jsonb)) as p
  on conflict (encontro_id, cadastro_id)
    do update set presente = excluded.presente, papel = excluded.papel;

  return encontro;
end
$$;
revoke all on function public.atividade_salvar_chamada(uuid, date, jsonb, text) from public, anon;
grant execute on function public.atividade_salvar_chamada(uuid, date, jsonb, text)
  to authenticated, service_role;

-- 6. Faltas seguidas nas atividades --------------------------------------------------------
create or replace function public.atividade_avaliar_ausencia(_atividade_id uuid, _cadastro_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limite integer;
  nome_atividade text;
  seguidas integer;
  inicio date;
  fim date;
  papel_atual text;
  vinculado boolean;
begin
  select coalesce(a.faltas_para_alerta, t.faltas_para_alerta, 3), a.nome
    into v_limite, nome_atividade
    from public.atividades a
    join public.atividade_tipos t on t.id = a.tipo_id
   where a.id = _atividade_id;
  if v_limite is null then
    return;
  end if;

  with ordenadas as (
    select p.data,
           sum(case when p.presente then 1 else 0 end)
             over (order by p.data desc rows unbounded preceding) as presencas_ate
      from public.atividade_presencas p
     where p.atividade_id = _atividade_id and p.cadastro_id = _cadastro_id
  )
  select count(*), min(data), max(data)
    into seguidas, inicio, fim
    from ordenadas where presencas_ate = 0;

  select case when p.papel = 'responsavel' then 'responsavel' else 'aluno' end into papel_atual
    from public.atividade_presencas p
   where p.atividade_id = _atividade_id and p.cadastro_id = _cadastro_id
   order by p.data desc limit 1;

  vinculado := exists (
      select 1 from public.atividade_integrantes i
       where i.atividade_id = _atividade_id and i.cadastro_id = _cadastro_id
    ) or exists (
      select 1 from public.atividade_responsaveis r
       where r.atividade_id = _atividade_id and r.cadastro_id = _cadastro_id
    );

  if seguidas >= v_limite and vinculado then
    update public.alertas_ausencia
       set faltas = seguidas, limite = v_limite, desde = inicio, ultima_falta = fim,
           papel = coalesce(papel_atual, 'aluno'), referencia_nome = nome_atividade
     where status = 'aberto' and origem = 'atividade'
       and referencia_id = _atividade_id and cadastro_id = _cadastro_id;
    if not found then
      insert into public.alertas_ausencia
        (cadastro_id, cadastro_nome, origem, referencia_id, referencia_nome, papel,
         faltas, limite, desde, ultima_falta)
      select _cadastro_id, c.nome_completo, 'atividade', _atividade_id, nome_atividade,
             coalesce(papel_atual, 'aluno'), seguidas, v_limite, inicio, fim
        from public.cadastros c where c.id = _cadastro_id;
    end if;
  else
    update public.alertas_ausencia
       set status = 'resolvido',
           resolvido_motivo = case
             when not vinculado then 'saiu'
             when seguidas = 0 then 'voltou'
             else 'ajustado'
           end,
           resolvido_em = now()
     where status = 'aberto' and origem = 'atividade'
       and referencia_id = _atividade_id and cadastro_id = _cadastro_id;
  end if;
end
$$;
revoke all on function public.atividade_avaliar_ausencia(uuid, uuid) from public, anon;
grant execute on function public.atividade_avaliar_ausencia(uuid, uuid) to service_role;

create or replace function public.atividade_presenca_alerta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.atividade_avaliar_ausencia(old.atividade_id, old.cadastro_id);
    return old;
  end if;
  perform public.atividade_avaliar_ausencia(new.atividade_id, new.cadastro_id);
  return new;
end
$$;
drop trigger if exists atividade_presenca_alerta on public.atividade_presencas;
create trigger atividade_presenca_alerta
  after insert or update of presente or delete on public.atividade_presencas
  for each row execute function public.atividade_presenca_alerta();

-- Reavalia todos de uma atividade (limite mudou).
create or replace function public.atividade_reavaliar(_atividade_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  pessoa uuid;
begin
  for pessoa in
    select distinct p.cadastro_id from public.atividade_presencas p
     where p.atividade_id = _atividade_id
  loop
    perform public.atividade_avaliar_ausencia(_atividade_id, pessoa);
  end loop;
end
$$;
revoke all on function public.atividade_reavaliar(uuid) from public, anon;
grant execute on function public.atividade_reavaliar(uuid) to service_role;

create or replace function public.atividade_limite_alerta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.atividade_reavaliar(new.id);
  return new;
end
$$;
drop trigger if exists atividade_limite_alerta on public.atividades;
create trigger atividade_limite_alerta
  after update of faltas_para_alerta on public.atividades
  for each row when (old.faltas_para_alerta is distinct from new.faltas_para_alerta)
  execute function public.atividade_limite_alerta();

-- Mudou o número do tipo: reavalia as atividades que usam o padrão.
create or replace function public.atividade_tipo_limite_alerta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  atividade uuid;
begin
  for atividade in
    select a.id from public.atividades a
     where a.tipo_id = new.id and a.faltas_para_alerta is null
  loop
    perform public.atividade_reavaliar(atividade);
  end loop;
  return new;
end
$$;
drop trigger if exists atividade_tipo_limite_alerta on public.atividade_tipos;
create trigger atividade_tipo_limite_alerta
  after update of faltas_para_alerta on public.atividade_tipos
  for each row when (old.faltas_para_alerta is distinct from new.faltas_para_alerta)
  execute function public.atividade_tipo_limite_alerta();

-- Saiu da atividade: resolve o alerta aberto.
create or replace function public.atividade_vinculo_removido_alerta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.atividade_avaliar_ausencia(old.atividade_id, old.cadastro_id);
  return old;
end
$$;
drop trigger if exists atividade_integrante_removido_alerta on public.atividade_integrantes;
create trigger atividade_integrante_removido_alerta
  after delete on public.atividade_integrantes
  for each row execute function public.atividade_vinculo_removido_alerta();
drop trigger if exists atividade_responsavel_removido_alerta on public.atividade_responsaveis;
create trigger atividade_responsavel_removido_alerta
  after delete on public.atividade_responsaveis
  for each row execute function public.atividade_vinculo_removido_alerta();

-- 7. Quem vê os alertas: agora também os responsáveis da atividade ------------------------
create or replace function public.alerta_visivel(_origem text, _referencia_id uuid, _cadastro_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_module_access(auth.uid(), 'analytics')
      or (
        (
          (_origem = 'ebd' and public.eh_professor_da_turma(_referencia_id))
          or (_origem = 'atividade' and public.eh_responsavel_da_atividade(_referencia_id))
        )
        and not exists (
          select 1 from public.cadastros c where c.id = _cadastro_id and c.user_id = auth.uid()
        )
      )
$$;

-- 8. Acompanhamento: presenças das atividades fixas como fonte nova -------------------------
create or replace function public.analytics_participacoes(_desde date, _ate date)
returns table (
  cadastro_id uuid,
  fonte text,
  referencia text,
  data date,
  presente boolean,
  categoria text,
  pago boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  if not public.has_module_access(auth.uid(), 'analytics') then
    raise exception 'Sua conta não tem acesso ao Acompanhamento.' using errcode = '42501';
  end if;

  return query
    select f.cadastro_id, 'ebd'::text, t.nome, f.data, f.presente, null::text, null::boolean
      from public.ebd_frequencia f
      join public.ebd_turmas t on t.id = f.turma_id
     where f.data between _desde and _ate

    union all

    select i.cadastro_id,
           case when e.categoria = 'Ensaio' then 'ensaio' else 'evento' end,
           e.titulo,
           e.data,
           coalesce(i.presenca = 'presente', false),
           e.categoria,
           coalesce(e.taxa, 0) > 0
      from public.evento_inscricoes i
      join public.eventos e on e.id = i.evento_id
     where i.cadastro_id is not null
       and i.status = 'confirmada'
       and e.status <> 'cancelado'
       and e.data between _desde and _ate
       and (
         i.presenca is not null
         or e.data < agora::date
         or (e.data = agora::date and e.hora_fim <= agora::time)
       )

    union all

    select c.id, 'papo'::text, 'Conversa concluída'::text, a.data, true, null::text, null::boolean
      from public.papo_reto_agendamentos a
      join public.cadastros c on c.user_id = a.user_id
     where a.status = 'concluido'
       and a.data between _desde and _ate

    union all

    select p.cadastro_id, 'atividade'::text, at.nome, p.data, p.presente, tp.nome, null::boolean
      from public.atividade_presencas p
      join public.atividades at on at.id = p.atividade_id
      join public.atividade_tipos tp on tp.id = at.tipo_id
     where p.data between _desde and _ate;
end
$$;
revoke all on function public.analytics_participacoes(date, date) from public, anon;
grant execute on function public.analytics_participacoes(date, date) to authenticated, service_role;

-- 9. Busca de membros para incluir na atividade ---------------------------------------------
-- Responsáveis podem não ter acesso à lista de membros: a busca entrega só nome
-- e congregação, e só para quem pode fazer a chamada da atividade.
create or replace function public.atividade_buscar_membros(_atividade_id uuid, _termo text)
returns table (id uuid, nome text, congregacao text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.pode_chamada_atividade(_atividade_id) then
    raise exception 'Sem permissão para incluir pessoas nesta atividade.' using errcode = '42501';
  end if;
  if length(trim(coalesce(_termo, ''))) < 2 then
    return;
  end if;

  return query
    select c.id, c.nome_completo, coalesce(g.nome, 'Sem congregação')
      from public.cadastros c
      left join public.congregacoes g on g.id = c.congregacao_id
     where c.nome_completo ilike '%' || trim(_termo) || '%'
     order by c.nome_completo
     limit 15;
end
$$;
revoke all on function public.atividade_buscar_membros(uuid, text) from public, anon;
grant execute on function public.atividade_buscar_membros(uuid, text) to authenticated, service_role;
