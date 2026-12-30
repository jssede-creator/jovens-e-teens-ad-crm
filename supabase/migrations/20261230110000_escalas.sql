-- Escalas das atividades fixas (recepção, louvor, músicos...).
--
-- Cada atividade pode ter uma escala por data. Na escala, cada pessoa entra
-- numa função (Recepção, Louvor, Músicos...), com um detalhe opcional (ex.:
-- "Teclado"). A pessoa escalada confirma ou avisa que não pode; quem monta a
-- escala vê as respostas e as recusas.
--
-- Quem monta: quem tem "Criar e gerenciar atividades fixas" ou é responsável
-- da atividade. Quem é escalado vê as próprias escalas (e a equipe do dia)
-- mesmo sem nenhuma permissão.
--
-- Depende de 20261229200000_atividades_fixas.sql. Pode rodar mais de uma vez.

-- 1. Tabelas ------------------------------------------------------------------------
create table if not exists public.escala_funcoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) > 0),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.escala_funcoes (nome) values ('Recepção'), ('Louvor'), ('Músicos')
on conflict (nome) do nothing;

create table if not exists public.escalas (
  id uuid primary key default gen_random_uuid(),
  atividade_id uuid not null references public.atividades(id) on delete cascade,
  data date not null,
  observacao text,
  created_at timestamptz not null default now(),
  unique (atividade_id, data)
);

create table if not exists public.escala_membros (
  id uuid primary key default gen_random_uuid(),
  escala_id uuid not null references public.escalas(id) on delete cascade,
  funcao_id uuid not null references public.escala_funcoes(id),
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  detalhe text,
  status text not null default 'pendente' check (status in ('pendente', 'confirmado', 'recusado')),
  motivo text,
  respondido_em timestamptz,
  created_at timestamptz not null default now(),
  unique (escala_id, funcao_id, cadastro_id)
);
create index if not exists escala_membros_cadastro_idx on public.escala_membros (cadastro_id);

-- 2. Quem pode o quê ------------------------------------------------------------------------
create or replace function public.eh_escalado(_escala_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.escala_membros m
      join public.cadastros c on c.id = m.cadastro_id
     where m.escala_id = _escala_id and c.user_id = auth.uid()
  )
$$;

create or replace function public.escala_atividade(_escala_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select e.atividade_id from public.escalas e where e.id = _escala_id
$$;

revoke all on function public.eh_escalado(uuid) from public, anon;
revoke all on function public.escala_atividade(uuid) from public, anon;
grant execute on function public.eh_escalado(uuid) to authenticated, service_role;
grant execute on function public.escala_atividade(uuid) to authenticated, service_role;

grant select, insert, update, delete on public.escala_funcoes to authenticated;
grant select, insert, update, delete on public.escalas to authenticated;
grant select, insert, update, delete on public.escala_membros to authenticated;
grant all on public.escala_funcoes, public.escalas, public.escala_membros to service_role;

alter table public.escala_funcoes enable row level security;
alter table public.escalas enable row level security;
alter table public.escala_membros enable row level security;

-- Funções: lista simples, qualquer conta lê; só quem gerencia muda.
drop policy if exists "escala_funcoes_read" on public.escala_funcoes;
create policy "escala_funcoes_read" on public.escala_funcoes
  for select to authenticated using (true);
drop policy if exists "escala_funcoes_write" on public.escala_funcoes;
create policy "escala_funcoes_write" on public.escala_funcoes
  for all to authenticated
  using (public.has_module_access(auth.uid(), 'atividades_gerenciar'))
  with check (public.has_module_access(auth.uid(), 'atividades_gerenciar'));

drop policy if exists "escalas_read" on public.escalas;
create policy "escalas_read" on public.escalas
  for select to authenticated
  using (public.pode_ver_atividade(atividade_id) or public.eh_escalado(id));
drop policy if exists "escalas_write" on public.escalas;
create policy "escalas_write" on public.escalas
  for all to authenticated
  using (public.pode_chamada_atividade(atividade_id))
  with check (public.pode_chamada_atividade(atividade_id));

drop policy if exists "escala_membros_read" on public.escala_membros;
create policy "escala_membros_read" on public.escala_membros
  for select to authenticated
  using (
    public.pode_ver_atividade(public.escala_atividade(escala_id))
    or public.eh_escalado(escala_id)
  );
drop policy if exists "escala_membros_write" on public.escala_membros;
create policy "escala_membros_write" on public.escala_membros
  for all to authenticated
  using (public.pode_chamada_atividade(public.escala_atividade(escala_id)))
  with check (public.pode_chamada_atividade(public.escala_atividade(escala_id)));

-- 3. A pessoa escalada responde ---------------------------------------------------------------
create or replace function public.escala_responder(_id uuid, _status text, _motivo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  dono uuid;
  quando date;
begin
  if _status not in ('confirmado', 'recusado') then
    raise exception 'Resposta inválida.' using errcode = '22023';
  end if;

  select c.user_id, e.data into dono, quando
    from public.escala_membros m
    join public.cadastros c on c.id = m.cadastro_id
    join public.escalas e on e.id = m.escala_id
   where m.id = _id;

  if dono is null or dono <> auth.uid() then
    raise exception 'Só a própria pessoa responde à escala.' using errcode = '42501';
  end if;
  if quando < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Esta escala já passou.' using errcode = '22023';
  end if;

  update public.escala_membros
     set status = _status,
         motivo = case when _status = 'recusado' then nullif(trim(coalesce(_motivo, '')), '') end,
         respondido_em = now()
   where id = _id;
end
$$;
revoke all on function public.escala_responder(uuid, text, text) from public, anon;
grant execute on function public.escala_responder(uuid, text, text) to authenticated, service_role;

-- 4. Minhas escalas: com atividade, horário e a equipe do dia ------------------------------
-- A pessoa escalada pode não ter acesso às atividades: a função entrega só o
-- necessário para ela se organizar.
create or replace function public.minhas_escalas(_desde date default null)
returns table (
  id uuid,
  escala_id uuid,
  data date,
  atividade_id uuid,
  atividade text,
  congregacao text,
  hora_inicio time,
  hora_fim time,
  local text,
  funcao text,
  detalhe text,
  status text,
  motivo text,
  observacao text,
  equipe jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, e.id, e.data, a.id, a.nome, coalesce(g.nome, '—'), a.hora_inicio, a.hora_fim,
         a.local, f.nome, m.detalhe, m.status, m.motivo, e.observacao,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'nome', c2.nome_completo,
                    'funcao', f2.nome,
                    'detalhe', m2.detalhe,
                    'status', m2.status
                  ) order by f2.nome, c2.nome_completo)
             from public.escala_membros m2
             join public.cadastros c2 on c2.id = m2.cadastro_id
             join public.escala_funcoes f2 on f2.id = m2.funcao_id
            where m2.escala_id = e.id
         ), '[]'::jsonb)
    from public.escala_membros m
    join public.cadastros c on c.id = m.cadastro_id and c.user_id = auth.uid()
    join public.escalas e on e.id = m.escala_id
    join public.atividades a on a.id = e.atividade_id
    join public.escala_funcoes f on f.id = m.funcao_id
    left join public.congregacoes g on g.id = a.congregacao_id
   where e.data >= coalesce(_desde, (now() at time zone 'America/Sao_Paulo')::date - 30)
   order by e.data, a.hora_inicio
$$;
revoke all on function public.minhas_escalas(date) from public, anon;
grant execute on function public.minhas_escalas(date) to authenticated, service_role;

-- 5. Recusas a resolver, para quem monta a escala -----------------------------------------
create or replace function public.escalas_recusas()
returns table (
  id uuid,
  escala_id uuid,
  data date,
  atividade_id uuid,
  atividade text,
  nome text,
  funcao text,
  motivo text,
  respondido_em timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, e.id, e.data, a.id, a.nome, c.nome_completo, f.nome, m.motivo, m.respondido_em
    from public.escala_membros m
    join public.escalas e on e.id = m.escala_id
    join public.atividades a on a.id = e.atividade_id
    join public.cadastros c on c.id = m.cadastro_id
    join public.escala_funcoes f on f.id = m.funcao_id
   where m.status = 'recusado'
     and e.data >= (now() at time zone 'America/Sao_Paulo')::date
     and public.pode_chamada_atividade(a.id)
   order by e.data, a.nome
$$;
revoke all on function public.escalas_recusas() from public, anon;
grant execute on function public.escalas_recusas() to authenticated, service_role;
