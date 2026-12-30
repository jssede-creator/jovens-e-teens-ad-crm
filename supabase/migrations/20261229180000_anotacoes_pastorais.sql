-- Anotações pastorais: sigilo do que a liderança escreve sobre cada pessoa.
--
-- Permissão nova "anotacoes_pastorais" (Ver anotações pastorais). Só quem tem
-- essa permissão (e o admin) lê ou escreve:
--   * as anotações da ficha do membro (antes bastava "Ver membros");
--   * as anotações do Papo reto (tabela nova, separada do agendamento, para
--     que quem agendou nunca as veja);
--   * a observação dos contatos da lista de cuidado.
-- O Analytics deixa de mostrar o assunto das conversas do Papo reto.
--
-- Depende de 20261229170000_analytics_cuidado.sql. Pode rodar mais de uma vez.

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
    'anotacoes_pastorais',
    'suporte',
    'configuracoes'
  ));

-- Papéis Administrador e Liderança recebem a permissão; os outros não.
insert into public.papel_permissoes (papel_id, module_key)
select id, 'anotacoes_pastorais' from public.papeis
 where nome in ('Administrador', 'Liderança')
on conflict do nothing;

-- 2. Anotações da ficha do membro ----------------------------------------------
drop policy if exists "membro_anotacoes_read" on public.membro_anotacoes;
create policy "membro_anotacoes_read" on public.membro_anotacoes
  for select to authenticated
  using (public.has_module_access(auth.uid(), 'anotacoes_pastorais'));

drop policy if exists "membro_anotacoes_insert" on public.membro_anotacoes;
create policy "membro_anotacoes_insert" on public.membro_anotacoes
  for insert to authenticated with check (
    public.has_module_access(auth.uid(), 'anotacoes_pastorais') and autor_id = auth.uid()
  );

-- Muda ou apaga: quem escreveu, se ainda tiver a permissão, ou o admin.
drop policy if exists "membro_anotacoes_update" on public.membro_anotacoes;
create policy "membro_anotacoes_update" on public.membro_anotacoes
  for update to authenticated
  using (
    (autor_id = auth.uid() and public.has_module_access(auth.uid(), 'anotacoes_pastorais'))
    or public.has_role(auth.uid(), 'admin')
  )
  with check (
    (autor_id = auth.uid() and public.has_module_access(auth.uid(), 'anotacoes_pastorais'))
    or public.has_role(auth.uid(), 'admin')
  );

drop policy if exists "membro_anotacoes_delete" on public.membro_anotacoes;
create policy "membro_anotacoes_delete" on public.membro_anotacoes
  for delete to authenticated
  using (
    (autor_id = auth.uid() and public.has_module_access(auth.uid(), 'anotacoes_pastorais'))
    or public.has_role(auth.uid(), 'admin')
  );

-- 3. Anotações do Papo reto ------------------------------------------------------
-- Tabela própria: a regra do agendamento deixa quem agendou ler a linha inteira,
-- então nada sigiloso pode ficar nela.
create table if not exists public.papo_reto_anotacoes (
  id uuid primary key default gen_random_uuid(),
  agendamento_id uuid not null references public.papo_reto_agendamentos(id) on delete cascade,
  corpo text not null check (length(trim(corpo)) > 0),
  autor_id uuid default auth.uid(),
  autor_nome text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists papo_reto_anotacoes_agendamento_idx
  on public.papo_reto_anotacoes (agendamento_id, created_at desc);
grant select, insert, update, delete on public.papo_reto_anotacoes to authenticated;
grant all on public.papo_reto_anotacoes to service_role;
alter table public.papo_reto_anotacoes enable row level security;

drop trigger if exists papo_reto_anotacoes_touch on public.papo_reto_anotacoes;
create trigger papo_reto_anotacoes_touch before update on public.papo_reto_anotacoes
  for each row execute function public.touch_updated_at();

drop policy if exists "papo_reto_anotacoes_read" on public.papo_reto_anotacoes;
create policy "papo_reto_anotacoes_read" on public.papo_reto_anotacoes
  for select to authenticated
  using (public.has_module_access(auth.uid(), 'anotacoes_pastorais'));

drop policy if exists "papo_reto_anotacoes_insert" on public.papo_reto_anotacoes;
create policy "papo_reto_anotacoes_insert" on public.papo_reto_anotacoes
  for insert to authenticated with check (
    public.has_module_access(auth.uid(), 'anotacoes_pastorais') and autor_id = auth.uid()
  );

drop policy if exists "papo_reto_anotacoes_update" on public.papo_reto_anotacoes;
create policy "papo_reto_anotacoes_update" on public.papo_reto_anotacoes
  for update to authenticated
  using (
    (autor_id = auth.uid() and public.has_module_access(auth.uid(), 'anotacoes_pastorais'))
    or public.has_role(auth.uid(), 'admin')
  )
  with check (
    (autor_id = auth.uid() and public.has_module_access(auth.uid(), 'anotacoes_pastorais'))
    or public.has_role(auth.uid(), 'admin')
  );

drop policy if exists "papo_reto_anotacoes_delete" on public.papo_reto_anotacoes;
create policy "papo_reto_anotacoes_delete" on public.papo_reto_anotacoes
  for delete to authenticated
  using (
    (autor_id = auth.uid() and public.has_module_access(auth.uid(), 'anotacoes_pastorais'))
    or public.has_role(auth.uid(), 'admin')
  );

-- 4. Analytics sem o assunto do Papo reto ------------------------------------------
-- Mesmo formato de 20261229170000; só a referência do Papo reto muda.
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

    -- O assunto é sigiloso: o Analytics só conta a conversa.
    select c.id, 'papo'::text, 'Conversa concluída'::text, a.data, true, null::text, null::boolean
      from public.papo_reto_agendamentos a
      join public.cadastros c on c.user_id = a.user_id
     where a.status = 'concluido'
       and a.data between _desde and _ate;
end
$$;
revoke all on function public.analytics_participacoes(date, date) from public, anon;
grant execute on function public.analytics_participacoes(date, date) to authenticated, service_role;

-- 5. Contatos da lista de cuidado -----------------------------------------------------
-- Leitura direta da tabela só com as duas permissões. A tela usa a função
-- abaixo, que entrega os contatos a quem tem Analytics e esconde a
-- observação de quem não tem a permissão de anotações pastorais.
drop policy if exists "cuidado_contatos_read" on public.cuidado_contatos;
create policy "cuidado_contatos_read" on public.cuidado_contatos
  for select to authenticated using (
    public.has_module_access(auth.uid(), 'analytics')
    and public.has_module_access(auth.uid(), 'anotacoes_pastorais')
  );

create or replace function public.cuidado_listar_contatos(_desde date)
returns table (
  id uuid,
  cadastro_id uuid,
  motivo text,
  canal text,
  observacao text,
  contatado_por_nome text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  pastoral boolean := public.has_module_access(auth.uid(), 'anotacoes_pastorais');
begin
  if not public.has_module_access(auth.uid(), 'analytics') then
    raise exception 'Sua conta não tem acesso ao Analytics.' using errcode = '42501';
  end if;

  return query
    select k.id, k.cadastro_id, k.motivo, k.canal,
           case when pastoral then k.observacao else null end,
           k.contatado_por_nome, k.created_at
      from public.cuidado_contatos k
     where k.created_at >= _desde
     order by k.created_at desc;
end
$$;
revoke all on function public.cuidado_listar_contatos(date) from public, anon;
grant execute on function public.cuidado_listar_contatos(date) to authenticated, service_role;
