-- Presença nos eventos (check-in) e entradas na hora.
--
-- Cada evento pode ter um "responsável pelo check-in". Ele marca quem chegou:
-- lendo o QR code do comprovante, digitando o código ou buscando pelo nome.
-- Quem chega sem inscrição entra como exceção ("na hora"), com o motivo e quem
-- registrou; em evento pago, a entrada na hora fica com o PIX pendente para o
-- aprovador conferir. Quem não fez check-in conta como ausente depois do fim
-- do evento (calculado na tela, nada é gravado).
--
-- Depende de 20261229140000_evento_aprovador.sql. Pode rodar mais de uma vez.

-- 1. Colunas -------------------------------------------------------------------
alter table public.eventos
  add column if not exists checkin_responsavel_id uuid,
  add column if not exists checkin_responsavel_nome text;

alter table public.evento_inscricoes
  add column if not exists cadastro_id uuid references public.cadastros(id) on delete set null,
  add column if not exists presenca text,
  add column if not exists presenca_em timestamptz,
  add column if not exists presenca_por uuid,
  add column if not exists presenca_por_nome text,
  add column if not exists origem text not null default 'reserva',
  add column if not exists excecao_motivo text;

-- Entrada na hora pode ser de alguém sem conta no CRM.
alter table public.evento_inscricoes alter column user_id drop not null;

alter table public.evento_inscricoes drop constraint if exists evento_inscricoes_presenca_check;
alter table public.evento_inscricoes add constraint evento_inscricoes_presenca_check
  check (presenca is null or presenca in ('presente', 'ausente'));

alter table public.evento_inscricoes drop constraint if exists evento_inscricoes_origem_check;
alter table public.evento_inscricoes add constraint evento_inscricoes_origem_check
  check (origem in ('reserva', 'na_hora'));

create index if not exists evento_inscricoes_codigo_idx on public.evento_inscricoes (evento_id, codigo);

-- Liga as inscrições antigas ao cadastro do membro (para o futuro Analytics).
update public.evento_inscricoes i
   set cadastro_id = c.id
  from public.cadastros c
 where i.cadastro_id is null and i.user_id is not null and c.user_id = i.user_id;

-- 2. Quem faz o check-in -------------------------------------------------------
create or replace function public.pode_fazer_checkin(_evento_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.eventos e
      where e.id = _evento_id
        and (
          e.checkin_responsavel_id = auth.uid()
          or (e.checkin_responsavel_id is null
              and public.has_module_access(auth.uid(), 'eventos_gerenciar'))
        )
    )
$$;
revoke all on function public.pode_fazer_checkin(uuid) from public, anon;
grant execute on function public.pode_fazer_checkin(uuid) to authenticated, service_role;

-- O responsável enxerga o evento e os inscritos, mesmo sem gerenciar eventos.
drop policy if exists "eventos_checkin_read" on public.eventos;
create policy "eventos_checkin_read" on public.eventos
  for select to authenticated using (checkin_responsavel_id = auth.uid());

drop policy if exists "inscricoes_checkin_read" on public.evento_inscricoes;
create policy "inscricoes_checkin_read" on public.evento_inscricoes
  for select to authenticated using (
    exists (
      select 1 from public.eventos e
      where e.id = evento_inscricoes.evento_id and e.checkin_responsavel_id = auth.uid()
    )
  );

-- Nome de quem está usando o sistema, para gravar "marcado por".
create or replace function public.nome_da_conta()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select c.nome_completo from public.cadastros c where c.user_id = auth.uid() limit 1),
    (select u.raw_user_meta_data ->> 'nome' from auth.users u where u.id = auth.uid()),
    (select u.email from auth.users u where u.id = auth.uid()),
    'Equipe'
  )
$$;
revoke all on function public.nome_da_conta() from public, anon;
grant execute on function public.nome_da_conta() to authenticated, service_role;

-- 3. Trava de atualização ------------------------------------------------------
-- Mesma regra da migração do aprovador, mais a presença: só quem faz o
-- check-in do evento muda presença, origem e motivo da exceção.
create or replace function public.evento_inscricao_ao_atualizar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or pg_trigger_depth() > 1 then
    return new;
  end if;

  if (new.evento_id is distinct from old.evento_id or new.user_id is distinct from old.user_id)
    and not public.has_module_access(auth.uid(), 'eventos_gerenciar')
  then
    raise exception 'Somente a liderança altera o evento ou o dono da inscrição.' using errcode = '42501';
  end if;

  if (new.pagamento is distinct from old.pagamento
    or new.codigo is distinct from old.codigo
    or new.confirmado_em is distinct from old.confirmado_em
    or new.confirmado_por is distinct from old.confirmado_por
    or new.confirmado_por_nome is distinct from old.confirmado_por_nome)
    and not public.pode_aprovar_inscricao(old.evento_id)
  then
    raise exception 'Somente o aprovador deste evento aprova inscrições.' using errcode = '42501';
  end if;

  if (new.presenca is distinct from old.presenca
    or new.presenca_em is distinct from old.presenca_em
    or new.presenca_por is distinct from old.presenca_por
    or new.presenca_por_nome is distinct from old.presenca_por_nome
    or new.origem is distinct from old.origem
    or new.excecao_motivo is distinct from old.excecao_motivo)
    and not public.pode_fazer_checkin(old.evento_id)
  then
    raise exception 'Somente o responsável pelo check-in marca presença.' using errcode = '42501';
  end if;

  return new;
end
$$;

-- 4. Ações do check-in ---------------------------------------------------------

-- Marca (ou desfaz) a presença de uma inscrição.
create or replace function public.evento_marcar_presenca(_inscricao_id uuid, _presenca text)
returns public.evento_inscricoes
language plpgsql
security definer
set search_path = public
as $$
declare
  linha public.evento_inscricoes;
begin
  select * into linha from public.evento_inscricoes where id = _inscricao_id;
  if not found then
    raise exception 'Inscrição não encontrada.' using errcode = 'P0002';
  end if;
  if not public.pode_fazer_checkin(linha.evento_id) then
    raise exception 'Somente o responsável pelo check-in marca presença.' using errcode = '42501';
  end if;
  if _presenca is not null and _presenca not in ('presente', 'ausente') then
    raise exception 'Presença inválida.' using errcode = '22023';
  end if;

  update public.evento_inscricoes
     set presenca = _presenca,
         presenca_em = case when _presenca is null then null else now() end,
         presenca_por = case when _presenca is null then null else auth.uid() end,
         presenca_por_nome = case when _presenca is null then null else public.nome_da_conta() end
   where id = _inscricao_id
  returning * into linha;
  return linha;
end
$$;
revoke all on function public.evento_marcar_presenca(uuid, text) from public, anon;
grant execute on function public.evento_marcar_presenca(uuid, text) to authenticated, service_role;

-- Check-in pelo código do comprovante (QR code ou digitado).
create or replace function public.evento_checkin_codigo(_evento_id uuid, _codigo text)
returns public.evento_inscricoes
language plpgsql
security definer
set search_path = public
as $$
declare
  linha public.evento_inscricoes;
begin
  if not public.pode_fazer_checkin(_evento_id) then
    raise exception 'Somente o responsável pelo check-in marca presença.' using errcode = '42501';
  end if;

  select * into linha
    from public.evento_inscricoes
   where evento_id = _evento_id and codigo = regexp_replace(_codigo, '\D', '', 'g')
   limit 1;
  if not found then
    raise exception 'Código não encontrado neste evento.' using errcode = 'P0002';
  end if;
  if linha.status = 'cancelada' then
    raise exception 'Esta inscrição foi cancelada.' using errcode = 'P0001';
  end if;

  return public.evento_marcar_presenca(linha.id, 'presente');
end
$$;
revoke all on function public.evento_checkin_codigo(uuid, text) from public, anon;
grant execute on function public.evento_checkin_codigo(uuid, text) to authenticated, service_role;

-- Busca de membros para a entrada na hora (o responsável pode não ler cadastros).
create or replace function public.evento_buscar_membros(_evento_id uuid, _termo text)
returns table (id uuid, nome text, email text, user_id uuid)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.pode_fazer_checkin(_evento_id) then
    raise exception 'Somente o responsável pelo check-in busca membros.' using errcode = '42501';
  end if;
  return query
    select c.id, c.nome_completo, c.email, c.user_id
      from public.cadastros c
     where length(trim(_termo)) >= 2
       and c.nome_completo ilike '%' || trim(_termo) || '%'
     order by c.nome_completo
     limit 8;
end
$$;
revoke all on function public.evento_buscar_membros(uuid, text) from public, anon;
grant execute on function public.evento_buscar_membros(uuid, text) to authenticated, service_role;

-- Entrada na hora: quem chegou sem inscrição. Exige o motivo.
-- Se a pessoa já tinha inscrição no evento, só marca a presença.
create or replace function public.evento_registrar_na_hora(
  _evento_id uuid,
  _cadastro_id uuid,
  _nome text,
  _email text,
  _motivo text
)
returns public.evento_inscricoes
language plpgsql
security definer
set search_path = public
as $$
declare
  cadastro public.cadastros;
  linha public.evento_inscricoes;
begin
  if not public.pode_fazer_checkin(_evento_id) then
    raise exception 'Somente o responsável pelo check-in registra entradas.' using errcode = '42501';
  end if;
  if coalesce(trim(_motivo), '') = '' then
    raise exception 'Informe o motivo da entrada sem inscrição.' using errcode = '22023';
  end if;

  if _cadastro_id is not null then
    select * into cadastro from public.cadastros where id = _cadastro_id;
    if not found then
      raise exception 'Membro não encontrado.' using errcode = 'P0002';
    end if;

    select * into linha
      from public.evento_inscricoes
     where evento_id = _evento_id
       and status = 'confirmada'
       and (cadastro_id = cadastro.id or (cadastro.user_id is not null and user_id = cadastro.user_id))
     limit 1;
    if found then
      return public.evento_marcar_presenca(linha.id, 'presente');
    end if;
  elsif coalesce(trim(_nome), '') = '' then
    raise exception 'Informe o nome de quem chegou.' using errcode = '22023';
  end if;

  insert into public.evento_inscricoes (
    evento_id, user_id, cadastro_id, nome, email, status,
    origem, excecao_motivo, presenca, presenca_em, presenca_por, presenca_por_nome
  ) values (
    _evento_id,
    cadastro.user_id,
    cadastro.id,
    coalesce(cadastro.nome_completo, trim(_nome)),
    coalesce(nullif(trim(coalesce(_email, '')), ''), cadastro.email, ''),
    'confirmada',
    'na_hora',
    trim(_motivo),
    'presente',
    now(),
    auth.uid(),
    public.nome_da_conta()
  )
  returning * into linha;
  return linha;
end
$$;
revoke all on function public.evento_registrar_na_hora(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.evento_registrar_na_hora(uuid, uuid, text, text, text)
  to authenticated, service_role;

-- 5. Inscrição nova já sai ligada ao cadastro do membro -------------------------
-- Mesmo corpo da migração de confirmação, mais o vínculo com o cadastro.
create or replace function public.evento_inscricao_ao_inserir()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.pagamento := case when public.evento_gratuito(new.evento_id) then 'isento' else 'pendente' end;
  new.codigo := public.evento_codigo_comprovante();
  new.confirmado_em := null;
  new.confirmado_por := null;
  new.confirmado_por_nome := null;
  if new.cadastro_id is null and new.user_id is not null then
    select c.id into new.cadastro_id from public.cadastros c where c.user_id = new.user_id limit 1;
  end if;
  -- Presença e exceção só entram pelas funções de check-in.
  if new.origem is distinct from 'na_hora'
    or (auth.uid() is not null and not public.pode_fazer_checkin(new.evento_id))
  then
    new.origem := 'reserva';
    new.excecao_motivo := null;
    new.presenca := null;
    new.presenca_em := null;
    new.presenca_por := null;
    new.presenca_por_nome := null;
  end if;
  return new;
end
$$;
