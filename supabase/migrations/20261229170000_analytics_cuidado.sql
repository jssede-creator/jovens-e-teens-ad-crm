-- Analytics, segunda etapa: novos indicadores e lista de cuidado.
--
-- 1. analytics_participacoes passa a trazer a categoria do evento e se ele é
--    pago, para comparar o comparecimento por categoria e gratuito × pago.
-- 2. analytics_membros passa a trazer telefone e vida ministerial (batismos e
--    cargo), para a lista de cuidado e o engajamento por vida ministerial.
-- 3. cuidado_contatos guarda cada contato feito pela liderança. O registro
--    também vira uma anotação na ficha do membro.
--
-- Depende de 20261229160000_analytics.sql e de membros_ficha. Pode rodar mais
-- de uma vez.

-- 1. Participações com categoria e taxa ---------------------------------------
-- O formato de retorno mudou: a função antiga precisa sair antes.
drop function if exists public.analytics_participacoes(date, date);

create function public.analytics_participacoes(_desde date, _ate date)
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
    raise exception 'Sua conta não tem acesso ao Analytics.' using errcode = '42501';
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

    select c.id, 'papo'::text, a.assunto, a.data, true, null::text, null::boolean
      from public.papo_reto_agendamentos a
      join public.cadastros c on c.user_id = a.user_id
     where a.status = 'concluido'
       and a.data between _desde and _ate;
end
$$;
revoke all on function public.analytics_participacoes(date, date) from public, anon;
grant execute on function public.analytics_participacoes(date, date) to authenticated, service_role;

-- 2. Membros com telefone e vida ministerial ------------------------------------
drop function if exists public.analytics_membros();

create function public.analytics_membros()
returns table (
  id uuid,
  nome text,
  congregacao text,
  data_nascimento date,
  data_cadastro timestamptz,
  telefone text,
  batizado_aguas boolean,
  batizado_espirito boolean,
  cargo text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_module_access(auth.uid(), 'analytics') then
    raise exception 'Sua conta não tem acesso ao Analytics.' using errcode = '42501';
  end if;

  return query
    select c.id, c.nome_completo, coalesce(g.nome, 'Sem congregação'),
           c.data_nascimento, c.data_cadastro, c.telefone,
           m.data_batismo_aguas is not null,
           m.data_batismo_espirito is not null,
           m.cargo
      from public.cadastros c
      left join public.congregacoes g on g.id = c.congregacao_id
      left join public.membro_ministerio m on m.cadastro_id = c.id
     order by c.nome_completo;
end
$$;
revoke all on function public.analytics_membros() from public, anon;
grant execute on function public.analytics_membros() to authenticated, service_role;

-- 3. Contatos da lista de cuidado ---------------------------------------------------
create table if not exists public.cuidado_contatos (
  id uuid primary key default gen_random_uuid(),
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  motivo text not null,
  canal text not null,
  observacao text,
  contatado_por uuid default auth.uid(),
  contatado_por_nome text,
  created_at timestamptz not null default now()
);
create index if not exists cuidado_contatos_cadastro_idx
  on public.cuidado_contatos (cadastro_id, created_at desc);

alter table public.cuidado_contatos drop constraint if exists cuidado_contatos_canal_check;
alter table public.cuidado_contatos add constraint cuidado_contatos_canal_check
  check (canal in ('whatsapp', 'ligacao', 'pessoalmente', 'visita', 'outro'));

grant select on public.cuidado_contatos to authenticated;
grant all on public.cuidado_contatos to service_role;
alter table public.cuidado_contatos enable row level security;

drop policy if exists "cuidado_contatos_read" on public.cuidado_contatos;
create policy "cuidado_contatos_read" on public.cuidado_contatos
  for select to authenticated using (public.has_module_access(auth.uid(), 'analytics'));

-- Registra o contato e deixa uma anotação na ficha do membro. Gravar pela
-- função permite que quem tem Analytics registre o contato mesmo sem a
-- permissão de gerenciar membros.
create or replace function public.cuidado_registrar_contato(
  _cadastro_id uuid,
  _motivo text,
  _canal text,
  _observacao text
)
returns public.cuidado_contatos
language plpgsql
security definer
set search_path = public
as $$
declare
  linha public.cuidado_contatos;
  quem text := public.nome_da_conta();
  rotulo_canal text;
begin
  if not public.has_module_access(auth.uid(), 'analytics') then
    raise exception 'Sua conta não tem acesso ao Analytics.' using errcode = '42501';
  end if;
  if coalesce(trim(_motivo), '') = '' then
    raise exception 'Informe o motivo do contato.' using errcode = '22023';
  end if;

  insert into public.cuidado_contatos (cadastro_id, motivo, canal, observacao, contatado_por, contatado_por_nome)
  values (_cadastro_id, trim(_motivo), _canal, nullif(trim(coalesce(_observacao, '')), ''), auth.uid(), quem)
  returning * into linha;

  rotulo_canal := case _canal
    when 'whatsapp' then 'WhatsApp'
    when 'ligacao' then 'ligação'
    when 'pessoalmente' then 'pessoalmente'
    when 'visita' then 'visita'
    else 'outro meio'
  end;

  -- A anotação é um extra: se a tabela de anotações não existir, o contato fica gravado.
  begin
    insert into public.membro_anotacoes (cadastro_id, titulo, corpo, autor_id, autor_nome)
    values (
      _cadastro_id,
      'Contato de cuidado (' || rotulo_canal || ')',
      'Motivo: ' || trim(_motivo) || coalesce(E'\n\n' || linha.observacao, ''),
      auth.uid(),
      quem
    );
  exception when undefined_table then
    null;
  end;

  return linha;
end
$$;
revoke all on function public.cuidado_registrar_contato(uuid, text, text, text) from public, anon;
grant execute on function public.cuidado_registrar_contato(uuid, text, text, text)
  to authenticated, service_role;
