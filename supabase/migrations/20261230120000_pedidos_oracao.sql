-- Pedidos de oração.
--
-- Quem tem conta no CRM pede oração e escolhe quem vê o pedido:
--   * 'lideranca'   — sigiloso: só quem tem "Ver anotações pastorais".
--   * 'intercessao' — a equipe de intercessão (permissão nova
--                     "oracao_intercessao") e a liderança pastoral. A pessoa
--                     pode pedir anonimato: a equipe não vê o nome; a
--                     liderança pastoral vê.
-- Quem vê o pedido marca "Estou orando"; a pessoa vê quantos oram por ela.
-- Ela mesma marca o pedido como respondido (com testemunho, se quiser) ou o
-- encerra.
--
-- Os pedidos só são lidos pelas funções abaixo (a tabela não é lida direto
-- por quem não é o autor), para o anonimato valer de verdade.
--
-- Pode rodar mais de uma vez.

-- 1. Permissão nova -----------------------------------------------------------------
alter table public.module_access drop constraint if exists module_access_module_key_check;
alter table public.module_access add constraint module_access_module_key_check
  check (module_key in (
    'membros','membros_gerenciar',
    'congregacoes','congregacoes_gerenciar',
    'ebd','ebd_chamada','ebd_turmas',
    'atividades','atividades_gerenciar',
    'calendario',
    'papo_reto','papo_reto_gerenciar',
    'oracao_intercessao',
    'projetos','projetos_gerenciar',
    'arquivos','arquivos_gerenciar',
    'eventos','eventos_gerenciar',
    'analytics',
    'anotacoes_pastorais',
    'suporte',
    'configuracoes'
  ));

insert into public.papel_permissoes (papel_id, module_key)
select p.id, 'oracao_intercessao'
  from public.papeis p
 where p.nome in ('Administrador', 'Liderança')
on conflict do nothing;

-- 2. Tabelas ------------------------------------------------------------------------
create table if not exists public.oracao_pedidos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  cadastro_id uuid references public.cadastros(id) on delete set null,
  autor_nome text not null,
  categoria text not null default 'Outro',
  texto text not null check (length(trim(texto)) between 3 and 2000),
  visibilidade text not null check (visibilidade in ('lideranca', 'intercessao')),
  anonimo boolean not null default false,
  status text not null default 'aberto' check (status in ('aberto', 'respondido', 'encerrado')),
  testemunho text check (testemunho is null or length(testemunho) <= 2000),
  encerrado_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists oracao_pedidos_user_idx on public.oracao_pedidos (user_id);
create index if not exists oracao_pedidos_status_idx on public.oracao_pedidos (status, created_at desc);

create table if not exists public.oracao_intercessoes (
  pedido_id uuid not null references public.oracao_pedidos(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (pedido_id, user_id)
);

drop trigger if exists oracao_pedidos_touch on public.oracao_pedidos;
create trigger oracao_pedidos_touch before update on public.oracao_pedidos
  for each row execute function public.touch_updated_at();

grant select, delete on public.oracao_pedidos to authenticated;
grant select on public.oracao_intercessoes to authenticated;
grant all on public.oracao_pedidos, public.oracao_intercessoes to service_role;

alter table public.oracao_pedidos enable row level security;
alter table public.oracao_intercessoes enable row level security;

-- Direto na tabela: só o autor lê e apaga o próprio pedido.
drop policy if exists "oracao_pedidos_autor_read" on public.oracao_pedidos;
create policy "oracao_pedidos_autor_read" on public.oracao_pedidos
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "oracao_pedidos_autor_delete" on public.oracao_pedidos;
create policy "oracao_pedidos_autor_delete" on public.oracao_pedidos
  for delete to authenticated using (user_id = auth.uid());

-- Intercessões: cada conta lê as próprias (o total vem pelas funções).
drop policy if exists "oracao_intercessoes_read" on public.oracao_intercessoes;
create policy "oracao_intercessoes_read" on public.oracao_intercessoes
  for select to authenticated using (user_id = auth.uid());

-- 3. Quem pode ver um pedido ---------------------------------------------------------------
create or replace function public.oracao_pode_ver(_pedido_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.oracao_pedidos p
     where p.id = _pedido_id
       and (
         p.user_id = auth.uid()
         or public.has_module_access(auth.uid(), 'anotacoes_pastorais')
         or (p.visibilidade = 'intercessao'
             and public.has_module_access(auth.uid(), 'oracao_intercessao'))
       )
  )
$$;
revoke all on function public.oracao_pode_ver(uuid) from public, anon;
grant execute on function public.oracao_pode_ver(uuid) to authenticated, service_role;

-- 4. Pedir oração ------------------------------------------------------------------------
create or replace function public.oracao_pedir(
  _categoria text,
  _texto text,
  _visibilidade text,
  _anonimo boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  novo uuid;
  meu_cadastro uuid;
  meu_nome text;
begin
  if auth.uid() is null then
    raise exception 'Entre no CRM para pedir oração.' using errcode = '42501';
  end if;
  if _visibilidade not in ('lideranca', 'intercessao') then
    raise exception 'Escolha quem vai ver o pedido.' using errcode = '22023';
  end if;

  select c.id, c.nome_completo into meu_cadastro, meu_nome
    from public.cadastros c where c.user_id = auth.uid() limit 1;
  if meu_nome is null then
    select coalesce(u.raw_user_meta_data ->> 'nome', u.email) into meu_nome
      from auth.users u where u.id = auth.uid();
  end if;

  insert into public.oracao_pedidos
    (user_id, cadastro_id, autor_nome, categoria, texto, visibilidade, anonimo)
  values (
    auth.uid(), meu_cadastro, coalesce(meu_nome, 'Conta do CRM'),
    coalesce(nullif(trim(_categoria), ''), 'Outro'), trim(_texto), _visibilidade,
    _visibilidade = 'intercessao' and coalesce(_anonimo, false)
  )
  returning id into novo;
  return novo;
end
$$;
revoke all on function public.oracao_pedir(text, text, text, boolean) from public, anon;
grant execute on function public.oracao_pedir(text, text, text, boolean) to authenticated, service_role;

-- 5. O autor marca como respondido, encerra ou reabre -------------------------------------
create or replace function public.oracao_atualizar(_id uuid, _status text, _testemunho text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if _status not in ('aberto', 'respondido', 'encerrado') then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;
  update public.oracao_pedidos
     set status = _status,
         testemunho = case
           when _status = 'respondido' then nullif(trim(coalesce(_testemunho, '')), '')
           else testemunho
         end,
         encerrado_em = case when _status = 'aberto' then null else now() end
   where id = _id and user_id = auth.uid();
  if not found then
    raise exception 'Só quem pediu muda a situação do pedido.' using errcode = '42501';
  end if;
end
$$;
revoke all on function public.oracao_atualizar(uuid, text, text) from public, anon;
grant execute on function public.oracao_atualizar(uuid, text, text) to authenticated, service_role;

-- 6. "Estou orando" (liga e desliga) --------------------------------------------------------
create or replace function public.oracao_orar(_pedido_id uuid, _orando boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.oracao_pode_ver(_pedido_id) then
    raise exception 'Sem acesso a este pedido.' using errcode = '42501';
  end if;
  if _orando then
    insert into public.oracao_intercessoes (pedido_id, user_id)
    values (_pedido_id, auth.uid())
    on conflict do nothing;
  else
    delete from public.oracao_intercessoes
     where pedido_id = _pedido_id and user_id = auth.uid();
  end if;
end
$$;
revoke all on function public.oracao_orar(uuid, boolean) from public, anon;
grant execute on function public.oracao_orar(uuid, boolean) to authenticated, service_role;

-- 7. Listagens ------------------------------------------------------------------------------
-- Pedidos que a conta vê (menos os próprios). Para a equipe de intercessão, o
-- nome de pedidos anônimos vem nulo; para a liderança pastoral, vem sempre.
create or replace function public.oracao_listar(_dias integer default 90)
returns table (
  id uuid,
  autor_nome text,
  categoria text,
  texto text,
  visibilidade text,
  anonimo boolean,
  status text,
  testemunho text,
  created_at timestamptz,
  encerrado_em timestamptz,
  orando integer,
  eu_orando boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id,
         case
           when p.anonimo and not public.has_module_access(auth.uid(), 'anotacoes_pastorais')
             then null
           else p.autor_nome
         end,
         p.categoria, p.texto, p.visibilidade, p.anonimo, p.status, p.testemunho,
         p.created_at, p.encerrado_em,
         (select count(*)::integer from public.oracao_intercessoes i where i.pedido_id = p.id),
         exists (select 1 from public.oracao_intercessoes i
                  where i.pedido_id = p.id and i.user_id = auth.uid())
    from public.oracao_pedidos p
   where p.user_id <> auth.uid()
     and p.created_at >= now() - make_interval(days => greatest(1, least(coalesce(_dias, 90), 730)))
     and (
       public.has_module_access(auth.uid(), 'anotacoes_pastorais')
       or (p.visibilidade = 'intercessao'
           and public.has_module_access(auth.uid(), 'oracao_intercessao'))
     )
   order by (p.status = 'aberto') desc, p.created_at desc
$$;
revoke all on function public.oracao_listar(integer) from public, anon;
grant execute on function public.oracao_listar(integer) to authenticated, service_role;

-- Os próprios pedidos, com quantas pessoas estão orando.
create or replace function public.oracao_meus_pedidos()
returns table (
  id uuid,
  categoria text,
  texto text,
  visibilidade text,
  anonimo boolean,
  status text,
  testemunho text,
  created_at timestamptz,
  encerrado_em timestamptz,
  orando integer
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.categoria, p.texto, p.visibilidade, p.anonimo, p.status, p.testemunho,
         p.created_at, p.encerrado_em,
         (select count(*)::integer from public.oracao_intercessoes i where i.pedido_id = p.id)
    from public.oracao_pedidos p
   where p.user_id = auth.uid()
   order by (p.status = 'aberto') desc, p.created_at desc
$$;
revoke all on function public.oracao_meus_pedidos() from public, anon;
grant execute on function public.oracao_meus_pedidos() to authenticated, service_role;
