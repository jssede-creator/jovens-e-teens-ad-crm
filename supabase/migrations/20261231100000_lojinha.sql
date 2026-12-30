-- Lojinha do ministério: camisetas, bonés, bótons, canecas, blusas...
--
-- * Qualquer pessoa com conta vê o catálogo e reserva (escolhe o tamanho e a
--   quantidade). A reserva segura o item: ele sai do "disponível" até ser
--   entregue ou cancelado.
-- * Quem tem a permissão nova "lojinha_gerenciar" cadastra produtos e
--   estoque, separa e entrega as reservas e registra vendas no balcão. A venda
--   baixa o estoque; cancelar a venda devolve.
-- * O CRM não cobra ninguém: só registra como foi pago (Pix, dinheiro, cartão).
--
-- Depende de 20261230130000_visitantes.sql (lista de permissões). Pode rodar
-- mais de uma vez.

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
    'visitantes',
    'lojinha_gerenciar',
    'projetos','projetos_gerenciar',
    'arquivos','arquivos_gerenciar',
    'eventos','eventos_gerenciar',
    'analytics',
    'anotacoes_pastorais',
    'suporte',
    'configuracoes'
  ));

insert into public.papel_permissoes (papel_id, module_key)
select p.id, 'lojinha_gerenciar'
  from public.papeis p
 where p.nome = 'Administrador'
on conflict do nothing;

-- 2. Tabelas ------------------------------------------------------------------------
create table if not exists public.loja_produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  descricao text,
  categoria text not null default 'Outro',
  preco numeric(10, 2) not null check (preco >= 0),
  foto_caminho text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Variação = tamanho, cor ou "Único". Cada uma tem o próprio estoque.
create table if not exists public.loja_variacoes (
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.loja_produtos(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 30),
  estoque integer not null default 0 check (estoque >= 0),
  estoque_minimo integer not null default 2 check (estoque_minimo >= 0),
  ordem integer not null default 0,
  unique (produto_id, nome)
);
create index if not exists loja_variacoes_produto_idx on public.loja_variacoes (produto_id, ordem);

create table if not exists public.loja_reservas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  nome text not null,
  observacao text,
  status text not null default 'pendente'
    check (status in ('pendente', 'separada', 'entregue', 'cancelada')),
  total numeric(10, 2) not null default 0,
  venda_id uuid,
  created_at timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists loja_reservas_status_idx on public.loja_reservas (status, created_at desc);
create index if not exists loja_reservas_user_idx on public.loja_reservas (user_id, created_at desc);

create table if not exists public.loja_reserva_itens (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid not null references public.loja_reservas(id) on delete cascade,
  variacao_id uuid not null references public.loja_variacoes(id) on delete cascade,
  quantidade integer not null check (quantidade between 1 and 20),
  preco_unit numeric(10, 2) not null
);
create index if not exists loja_reserva_itens_var_idx on public.loja_reserva_itens (variacao_id);

create table if not exists public.loja_vendas (
  id uuid primary key default gen_random_uuid(),
  origem text not null default 'balcao' check (origem in ('balcao', 'reserva')),
  reserva_id uuid references public.loja_reservas(id) on delete set null,
  comprador_nome text,
  forma_pagamento text not null check (forma_pagamento in ('pix', 'dinheiro', 'cartao', 'outro')),
  total numeric(10, 2) not null default 0,
  vendido_por uuid default auth.uid(),
  vendido_por_nome text,
  cancelada boolean not null default false,
  cancelada_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists loja_vendas_data_idx on public.loja_vendas (created_at desc);

create table if not exists public.loja_venda_itens (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.loja_vendas(id) on delete cascade,
  variacao_id uuid references public.loja_variacoes(id) on delete set null,
  produto_id uuid references public.loja_produtos(id) on delete set null,
  produto_nome text not null,
  variacao_nome text not null,
  quantidade integer not null check (quantidade > 0),
  preco_unit numeric(10, 2) not null
);
create index if not exists loja_venda_itens_venda_idx on public.loja_venda_itens (venda_id);

drop trigger if exists loja_produtos_touch on public.loja_produtos;
create trigger loja_produtos_touch before update on public.loja_produtos
  for each row execute function public.touch_updated_at();

grant select, insert, update, delete on public.loja_produtos, public.loja_variacoes,
  public.loja_reservas, public.loja_reserva_itens, public.loja_vendas,
  public.loja_venda_itens to authenticated;
grant all on public.loja_produtos, public.loja_variacoes, public.loja_reservas,
  public.loja_reserva_itens, public.loja_vendas, public.loja_venda_itens to service_role;

alter table public.loja_produtos enable row level security;
alter table public.loja_variacoes enable row level security;
alter table public.loja_reservas enable row level security;
alter table public.loja_reserva_itens enable row level security;
alter table public.loja_vendas enable row level security;
alter table public.loja_venda_itens enable row level security;

-- Produtos e variações: todos leem os ativos; a equipe da lojinha lê e escreve tudo.
drop policy if exists loja_produtos_ler on public.loja_produtos;
create policy loja_produtos_ler on public.loja_produtos for select to authenticated
  using (ativo or public.has_module_access(auth.uid(), 'lojinha_gerenciar'));
drop policy if exists loja_produtos_gerenciar on public.loja_produtos;
create policy loja_produtos_gerenciar on public.loja_produtos for all to authenticated
  using (public.has_module_access(auth.uid(), 'lojinha_gerenciar'))
  with check (public.has_module_access(auth.uid(), 'lojinha_gerenciar'));

drop policy if exists loja_variacoes_ler on public.loja_variacoes;
create policy loja_variacoes_ler on public.loja_variacoes for select to authenticated
  using (exists (select 1 from public.loja_produtos p
                  where p.id = produto_id
                    and (p.ativo or public.has_module_access(auth.uid(), 'lojinha_gerenciar'))));
drop policy if exists loja_variacoes_gerenciar on public.loja_variacoes;
create policy loja_variacoes_gerenciar on public.loja_variacoes for all to authenticated
  using (public.has_module_access(auth.uid(), 'lojinha_gerenciar'))
  with check (public.has_module_access(auth.uid(), 'lojinha_gerenciar'));

-- Reservas: cada um lê as suas; a equipe lê todas. Criar e mudar, só pelas funções.
drop policy if exists loja_reservas_ler on public.loja_reservas;
create policy loja_reservas_ler on public.loja_reservas for select to authenticated
  using (user_id = auth.uid() or public.has_module_access(auth.uid(), 'lojinha_gerenciar'));
drop policy if exists loja_reserva_itens_ler on public.loja_reserva_itens;
create policy loja_reserva_itens_ler on public.loja_reserva_itens for select to authenticated
  using (exists (select 1 from public.loja_reservas r
                  where r.id = reserva_id
                    and (r.user_id = auth.uid()
                         or public.has_module_access(auth.uid(), 'lojinha_gerenciar'))));

-- Vendas: só a equipe lê. Criar e cancelar, só pelas funções.
drop policy if exists loja_vendas_ler on public.loja_vendas;
create policy loja_vendas_ler on public.loja_vendas for select to authenticated
  using (public.has_module_access(auth.uid(), 'lojinha_gerenciar'));
drop policy if exists loja_venda_itens_ler on public.loja_venda_itens;
create policy loja_venda_itens_ler on public.loja_venda_itens for select to authenticated
  using (public.has_module_access(auth.uid(), 'lojinha_gerenciar'));

-- 3. Fotos dos produtos -------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('lojinha', 'lojinha', true)
on conflict (id) do nothing;

drop policy if exists "lojinha_read" on storage.objects;
create policy "lojinha_read" on storage.objects
  for select to authenticated using (bucket_id = 'lojinha');
drop policy if exists "lojinha_insert" on storage.objects;
create policy "lojinha_insert" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'lojinha' and public.has_module_access(auth.uid(), 'lojinha_gerenciar'));
drop policy if exists "lojinha_update" on storage.objects;
create policy "lojinha_update" on storage.objects
  for update to authenticated using (
    bucket_id = 'lojinha' and public.has_module_access(auth.uid(), 'lojinha_gerenciar'));
drop policy if exists "lojinha_delete" on storage.objects;
create policy "lojinha_delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'lojinha' and public.has_module_access(auth.uid(), 'lojinha_gerenciar'));

-- 4. Funções ------------------------------------------------------------------------
-- Quanto de cada variação está preso em reservas abertas.
create or replace function public.loja_reservado(_variacao_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(i.quantidade), 0)::integer
    from public.loja_reserva_itens i
    join public.loja_reservas r on r.id = i.reserva_id
   where i.variacao_id = _variacao_id
     and r.status in ('pendente', 'separada')
$$;
revoke all on function public.loja_reservado(uuid) from public, anon;
grant execute on function public.loja_reservado(uuid) to authenticated, service_role;

create or replace function public.loja_meu_nome()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select c.nome_completo from public.cadastros c where c.user_id = auth.uid() limit 1),
    (select coalesce(u.raw_user_meta_data ->> 'nome', u.email) from auth.users u where u.id = auth.uid()),
    '—')
$$;
revoke all on function public.loja_meu_nome() from public, anon;
grant execute on function public.loja_meu_nome() to authenticated, service_role;

-- Catálogo: produtos ativos com o disponível de cada variação.
create or replace function public.loja_catalogo()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'nome', p.nome, 'descricao', p.descricao, 'categoria', p.categoria,
           'preco', p.preco, 'foto_caminho', p.foto_caminho,
           'variacoes', (
             select coalesce(jsonb_agg(jsonb_build_object(
                      'id', v.id, 'nome', v.nome,
                      'disponivel', greatest(v.estoque - public.loja_reservado(v.id), 0))
                      order by v.ordem, v.nome), '[]'::jsonb)
               from public.loja_variacoes v where v.produto_id = p.id))
           order by p.categoria, p.nome), '[]'::jsonb)
    from public.loja_produtos p
   where p.ativo
$$;
revoke all on function public.loja_catalogo() from public, anon;
grant execute on function public.loja_catalogo() to authenticated, service_role;

-- Reservar. _itens: [{"variacao_id": "...", "quantidade": 1}, ...]
create or replace function public.loja_reservar(_itens jsonb, _observacao text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  var public.loja_variacoes%rowtype;
  prod public.loja_produtos%rowtype;
  qtd integer;
  livre integer;
  nova uuid;
  soma numeric(10, 2) := 0;
  abertas integer;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para reservar.' using errcode = '42501';
  end if;
  if coalesce(jsonb_typeof(_itens), '') <> 'array' or jsonb_array_length(_itens) = 0 then
    raise exception 'Escolha pelo menos um item.' using errcode = '22023';
  end if;
  if jsonb_array_length(_itens) > 20 then
    raise exception 'Reserva grande demais: no máximo 20 itens diferentes.' using errcode = '22023';
  end if;
  select count(*) into abertas from public.loja_reservas
   where user_id = auth.uid() and status in ('pendente', 'separada');
  if abertas >= 5 then
    raise exception 'Você já tem 5 reservas abertas. Retire ou cancele alguma antes.' using errcode = '22023';
  end if;

  insert into public.loja_reservas (user_id, nome, observacao)
  values (auth.uid(), public.loja_meu_nome(), nullif(trim(coalesce(_observacao, '')), ''))
  returning id into nova;

  for item in select * from jsonb_array_elements(_itens) loop
    qtd := coalesce((item ->> 'quantidade')::integer, 0);
    if qtd < 1 or qtd > 20 then
      raise exception 'Quantidade inválida.' using errcode = '22023';
    end if;
    select * into var from public.loja_variacoes
     where id = (item ->> 'variacao_id')::uuid for update;
    if not found then
      raise exception 'Um dos itens não existe mais. Atualize a página.' using errcode = '22023';
    end if;
    select * into prod from public.loja_produtos where id = var.produto_id;
    if not prod.ativo then
      raise exception '"%" saiu do catálogo.', prod.nome using errcode = '22023';
    end if;
    livre := var.estoque - public.loja_reservado(var.id);
    if livre < qtd then
      raise exception 'Só % disponível de "%" (%).', greatest(livre, 0), prod.nome, var.nome
        using errcode = '22023';
    end if;
    insert into public.loja_reserva_itens (reserva_id, variacao_id, quantidade, preco_unit)
    values (nova, var.id, qtd, prod.preco);
    soma := soma + qtd * prod.preco;
  end loop;

  update public.loja_reservas set total = soma where id = nova;
  return nova;
end
$$;
revoke all on function public.loja_reservar(jsonb, text) from public, anon;
grant execute on function public.loja_reservar(jsonb, text) to authenticated, service_role;

-- Reservas com os itens (as minhas, ou todas para a equipe).
create or replace function public.loja_reservas_listar(_todas boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  equipe boolean := public.has_module_access(auth.uid(), 'lojinha_gerenciar');
begin
  if _todas and not equipe then
    raise exception 'Sua conta não tem a permissão de gerenciar a lojinha.' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', r.id, 'nome', r.nome, 'observacao', r.observacao, 'status', r.status,
             'total', r.total, 'created_at', r.created_at, 'atualizado_em', r.atualizado_em,
             'itens', (
               select coalesce(jsonb_agg(jsonb_build_object(
                        'id', i.id, 'variacao_id', i.variacao_id, 'quantidade', i.quantidade,
                        'preco_unit', i.preco_unit, 'produto', p.nome, 'variacao', v.nome,
                        'foto_caminho', p.foto_caminho)), '[]'::jsonb)
                 from public.loja_reserva_itens i
                 join public.loja_variacoes v on v.id = i.variacao_id
                 join public.loja_produtos p on p.id = v.produto_id
                where i.reserva_id = r.id))
             order by r.created_at desc), '[]'::jsonb)
      from public.loja_reservas r
     where (case when _todas then true else r.user_id = auth.uid() end)
       and (r.status in ('pendente', 'separada') or r.created_at > now() - interval '90 days')
  );
end
$$;
revoke all on function public.loja_reservas_listar(boolean) from public, anon;
grant execute on function public.loja_reservas_listar(boolean) to authenticated, service_role;

-- Mudar o status de uma reserva: quem reservou cancela a própria (se ainda não
-- foi entregue); a equipe separa, volta para pendente ou cancela.
create or replace function public.loja_reserva_status(_id uuid, _status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.loja_reservas%rowtype;
  equipe boolean := public.has_module_access(auth.uid(), 'lojinha_gerenciar');
begin
  select * into r from public.loja_reservas where id = _id for update;
  if not found then
    raise exception 'Reserva não encontrada.' using errcode = '22023';
  end if;
  if r.status in ('entregue', 'cancelada') then
    raise exception 'Esta reserva já foi encerrada.' using errcode = '22023';
  end if;
  if _status not in ('pendente', 'separada', 'cancelada') then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;
  if not equipe and not (r.user_id = auth.uid() and _status = 'cancelada') then
    raise exception 'Só a equipe da lojinha muda esta reserva.' using errcode = '42501';
  end if;
  update public.loja_reservas set status = _status, atualizado_em = now() where id = _id;
end
$$;
revoke all on function public.loja_reserva_status(uuid, text) from public, anon;
grant execute on function public.loja_reserva_status(uuid, text) to authenticated, service_role;

-- Registrar venda. Com _reserva_id, vende os itens da reserva (que já estavam
-- separados para a pessoa); sem, vende no balcão o que estiver disponível.
create or replace function public.loja_registrar_venda(
  _itens jsonb, _forma text, _comprador text, _reserva_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.loja_reservas%rowtype;
  item record;
  var public.loja_variacoes%rowtype;
  prod public.loja_produtos%rowtype;
  livre integer;
  venda uuid;
  soma numeric(10, 2) := 0;
begin
  if not public.has_module_access(auth.uid(), 'lojinha_gerenciar') then
    raise exception 'Sua conta não tem a permissão de gerenciar a lojinha.' using errcode = '42501';
  end if;
  if _forma not in ('pix', 'dinheiro', 'cartao', 'outro') then
    raise exception 'Escolha a forma de pagamento.' using errcode = '22023';
  end if;

  if _reserva_id is not null then
    select * into r from public.loja_reservas where id = _reserva_id for update;
    if not found or r.status not in ('pendente', 'separada') then
      raise exception 'Esta reserva não está mais aberta.' using errcode = '22023';
    end if;
  elsif coalesce(jsonb_typeof(_itens), '') <> 'array' or jsonb_array_length(_itens) = 0 then
    raise exception 'Adicione pelo menos um item.' using errcode = '22023';
  end if;

  insert into public.loja_vendas (origem, reserva_id, comprador_nome, forma_pagamento, vendido_por_nome)
  values (case when _reserva_id is null then 'balcao' else 'reserva' end, _reserva_id,
          coalesce(nullif(trim(coalesce(_comprador, '')), ''), r.nome), _forma, public.loja_meu_nome())
  returning id into venda;

  for item in
    select (x ->> 'variacao_id')::uuid as variacao_id, (x ->> 'quantidade')::integer as quantidade,
           null::numeric as preco
      from jsonb_array_elements(case when _reserva_id is null then _itens else '[]'::jsonb end) x
    union all
    select i.variacao_id, i.quantidade, i.preco_unit
      from public.loja_reserva_itens i where i.reserva_id = _reserva_id
  loop
    if item.quantidade is null or item.quantidade < 1 then
      raise exception 'Quantidade inválida.' using errcode = '22023';
    end if;
    select * into var from public.loja_variacoes where id = item.variacao_id for update;
    if not found then
      raise exception 'Um dos itens não existe mais.' using errcode = '22023';
    end if;
    select * into prod from public.loja_produtos where id = var.produto_id;
    -- No balcão, o que está reservado para outras pessoas não entra.
    livre := case when _reserva_id is null then var.estoque - public.loja_reservado(var.id)
                  else var.estoque end;
    if livre < item.quantidade then
      raise exception 'Estoque insuficiente de "%" (%): só %.', prod.nome, var.nome, greatest(livre, 0)
        using errcode = '22023';
    end if;
    update public.loja_variacoes set estoque = estoque - item.quantidade where id = var.id;
    insert into public.loja_venda_itens
      (venda_id, variacao_id, produto_id, produto_nome, variacao_nome, quantidade, preco_unit)
    values (venda, var.id, prod.id, prod.nome, var.nome, item.quantidade, coalesce(item.preco, prod.preco));
    soma := soma + item.quantidade * coalesce(item.preco, prod.preco);
  end loop;

  update public.loja_vendas set total = soma where id = venda;
  if _reserva_id is not null then
    update public.loja_reservas
       set status = 'entregue', venda_id = venda, atualizado_em = now()
     where id = _reserva_id;
  end if;
  return venda;
end
$$;
revoke all on function public.loja_registrar_venda(jsonb, text, text, uuid) from public, anon;
grant execute on function public.loja_registrar_venda(jsonb, text, text, uuid) to authenticated, service_role;

-- Cancelar venda: devolve ao estoque o que foi vendido.
create or replace function public.loja_cancelar_venda(_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.loja_vendas%rowtype;
begin
  if not public.has_module_access(auth.uid(), 'lojinha_gerenciar') then
    raise exception 'Sua conta não tem a permissão de gerenciar a lojinha.' using errcode = '42501';
  end if;
  select * into v from public.loja_vendas where id = _id for update;
  if not found or v.cancelada then
    raise exception 'Venda não encontrada ou já cancelada.' using errcode = '22023';
  end if;
  update public.loja_variacoes lv
     set estoque = lv.estoque + i.quantidade
    from (select variacao_id, sum(quantidade)::integer as quantidade
            from public.loja_venda_itens
           where venda_id = _id and variacao_id is not null
           group by variacao_id) i
   where i.variacao_id = lv.id;
  update public.loja_vendas set cancelada = true, cancelada_em = now() where id = _id;
  if v.reserva_id is not null then
    update public.loja_reservas set status = 'cancelada', atualizado_em = now()
     where id = v.reserva_id;
  end if;
end
$$;
revoke all on function public.loja_cancelar_venda(uuid) from public, anon;
grant execute on function public.loja_cancelar_venda(uuid) to authenticated, service_role;
