-- Aniversariantes na tela inicial e no sino.
--
-- Quem tem "Ver membros" vê todos os aniversariantes. Professores veem os
-- alunos das próprias classes da EBD, e responsáveis veem os integrantes das
-- próprias atividades fixas, mesmo sem a permissão de membros.
--
-- Depende de 20261229190000_alerta_ausencia.sql e
-- 20261229200000_atividades_fixas.sql. Pode rodar mais de uma vez.

create or replace function public.aniversariantes_proximos(_dias integer default 7)
returns table (
  cadastro_id uuid,
  nome text,
  nascimento date,
  proximo date,
  dias integer,
  idade integer,
  congregacao text,
  telefone text,
  vinculo text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  todos boolean := public.has_module_access(auth.uid(), 'membros');
begin
  if auth.uid() is null then
    return;
  end if;

  return query
  with visiveis as (
    -- Todos, para quem vê membros.
    select c.id, null::text as vinculo
      from public.cadastros c
     where todos
    union
    -- Alunos das classes em que a conta é professora.
    select m.cadastro_id, 'EBD · ' || t.nome
      from public.ebd_turma_professores p
      join public.cadastros eu on eu.id = p.cadastro_id and eu.user_id = auth.uid()
      join public.ebd_matriculas m on m.turma_id = p.turma_id
      join public.ebd_turmas t on t.id = p.turma_id
     where not todos
    union
    -- Integrantes das atividades em que a conta é responsável.
    select i.cadastro_id, a.nome
      from public.atividade_responsaveis r
      join public.cadastros eu on eu.id = r.cadastro_id and eu.user_id = auth.uid()
      join public.atividade_integrantes i on i.atividade_id = r.atividade_id
      join public.atividades a on a.id = r.atividade_id
     where not todos
  ),
  pessoas as (
    select distinct on (c.id)
           c.id, c.nome_completo, c.data_nascimento, c.telefone, c.user_id,
           g.nome as congregacao, v.vinculo,
           extract(year from age(hoje, c.data_nascimento))::integer as anos
      from visiveis v
      join public.cadastros c on c.id = v.id
      left join public.congregacoes g on g.id = c.congregacao_id
     where c.data_nascimento is not null
     order by c.id, v.vinculo
  ),
  calculado as (
    select p.*,
           case
             when (p.data_nascimento + make_interval(years => p.anos))::date = hoje then hoje
             else (p.data_nascimento + make_interval(years => p.anos + 1))::date
           end as prox
      from pessoas p
  )
  select k.id, k.nome_completo, k.data_nascimento, k.prox, (k.prox - hoje)::integer,
         extract(year from age(k.prox, k.data_nascimento))::integer,
         coalesce(k.congregacao, 'Sem congregação'), k.telefone, k.vinculo
    from calculado k
   where (k.prox - hoje) <= greatest(0, least(coalesce(_dias, 7), 60))
     and k.user_id is distinct from auth.uid()
   order by k.prox, k.nome_completo;
end
$$;
revoke all on function public.aniversariantes_proximos(integer) from public, anon;
grant execute on function public.aniversariantes_proximos(integer) to authenticated, service_role;
