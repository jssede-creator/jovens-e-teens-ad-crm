-- Analytics: cruza a participação de cada membro em EBD, eventos, ensaios e
-- Papo reto. O banco junta tudo em uma lista única de participações; as telas
-- só calculam a partir dela. Uma fonte nova entra aqui sem mexer nas telas.
--
-- Acesso pela permissão nova "analytics" (o admin já tem tudo).
-- Depende de 20261229150000_evento_presenca.sql. Pode rodar mais de uma vez.

-- 1. Permissão nova -------------------------------------------------------------
alter table public.module_access drop constraint if exists module_access_module_key_check;
alter table public.module_access add constraint module_access_module_key_check
  check (module_key in (
    'membros','membros_gerenciar',
    'congregacoes','congregacoes_gerenciar',
    'ebd','ebd_chamada','ebd_turmas',
    'calendario',
    'papo_reto','papo_reto_gerenciar',
    'projetos','projetos_gerenciar',
    'arquivos','arquivos_gerenciar',
    'eventos','eventos_gerenciar',
    'analytics',
    'suporte',
    'configuracoes'
  ));

-- 2. Participações ----------------------------------------------------------------
-- Uma linha por oportunidade de participação de um membro:
--   ebd      chamada da classe (presente ou falta)
--   evento   inscrição em evento que já terminou ou já teve check-in
--   ensaio   o mesmo, para eventos da categoria "Ensaio"
--   papo     conversa do Papo reto concluída (sempre presente)
create or replace function public.analytics_participacoes(_desde date, _ate date)
returns table (
  cadastro_id uuid,
  fonte text,
  referencia text,
  data date,
  presente boolean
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
    select f.cadastro_id, 'ebd'::text, t.nome, f.data, f.presente
      from public.ebd_frequencia f
      join public.ebd_turmas t on t.id = f.turma_id
     where f.data between _desde and _ate

    union all

    select i.cadastro_id,
           case when e.categoria = 'Ensaio' then 'ensaio' else 'evento' end,
           e.titulo,
           e.data,
           coalesce(i.presenca = 'presente', false)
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

    select c.id, 'papo'::text, a.assunto, a.data, true
      from public.papo_reto_agendamentos a
      join public.cadastros c on c.user_id = a.user_id
     where a.status = 'concluido'
       and a.data between _desde and _ate;
end
$$;
revoke all on function public.analytics_participacoes(date, date) from public, anon;
grant execute on function public.analytics_participacoes(date, date) to authenticated, service_role;

-- 3. Membros ----------------------------------------------------------------------
-- Dados básicos de quem pode aparecer no Analytics. Quem tem Analytics pode não
-- ter a permissão de ver membros, então a função entrega só o necessário.
create or replace function public.analytics_membros()
returns table (
  id uuid,
  nome text,
  congregacao text,
  data_nascimento date,
  data_cadastro timestamptz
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
           c.data_nascimento, c.data_cadastro
      from public.cadastros c
      left join public.congregacoes g on g.id = c.congregacao_id
     order by c.nome_completo;
end
$$;
revoke all on function public.analytics_membros() from public, anon;
grant execute on function public.analytics_membros() to authenticated, service_role;
