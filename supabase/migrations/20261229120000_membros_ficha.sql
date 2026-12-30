-- Ficha do membro: vida ministerial, anotações e documentos, mais a exclusão
-- de membros pelo administrador.
--
-- 1. membro_ministerio — sexo, batismo nas águas, batismo com o Espírito Santo
--    e cargo. Fica fora de "cadastros" de propósito: a própria pessoa pode
--    editar o cadastro dela (cadastros_self_update), e cargo não é algo que
--    ela mesma se atribui.
-- 2. membro_anotacoes — notas da liderança sobre o membro, com autor e data.
-- 3. membro_documentos — arquivos ligados ao membro (bucket privado
--    "membros-documentos", pasta "<cadastro_id>/").
-- 4. Exclusão: matrícula e frequência da EBD passam a sair junto com o
--    cadastro. Antes a chave estrangeira sem "on delete cascade" impedia
--    excluir quem já tinha sido matriculado.
--
-- Idempotente: pode rodar de novo sem erro.

-- 1. Vida ministerial --------------------------------------------------------

create table if not exists public.membro_ministerio (
  cadastro_id uuid primary key references public.cadastros(id) on delete cascade,
  sexo text check (sexo in ('M', 'F')),
  data_batismo_aguas date,
  data_batismo_espirito date,
  cargo text check (cargo in (
    'diacono', 'presbitero', 'evangelista', 'missionario', 'pastor',
    'diaconisa', 'missionaria'
  )),
  data_consagracao date,
  -- Cargo masculino só para homem e feminino só para mulher.
  constraint membro_ministerio_cargo_sexo check (
    cargo is null
    or (sexo = 'M' and cargo in ('diacono', 'presbitero', 'evangelista', 'missionario', 'pastor'))
    or (sexo = 'F' and cargo in ('diaconisa', 'missionaria'))
  ),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
grant select, insert, update, delete on public.membro_ministerio to authenticated;
grant all on public.membro_ministerio to service_role;
alter table public.membro_ministerio enable row level security;

drop trigger if exists membro_ministerio_touch on public.membro_ministerio;
create trigger membro_ministerio_touch before update on public.membro_ministerio
  for each row execute function public.touch_updated_at();

drop policy if exists "membro_ministerio_read" on public.membro_ministerio;
create policy "membro_ministerio_read" on public.membro_ministerio
  for select to authenticated using (
    public.has_module_access(auth.uid(), 'membros')
    or exists (
      select 1 from public.cadastros c
      where c.id = cadastro_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "membro_ministerio_insert" on public.membro_ministerio;
create policy "membro_ministerio_insert" on public.membro_ministerio
  for insert to authenticated
  with check (public.has_module_access(auth.uid(), 'membros_gerenciar'));

drop policy if exists "membro_ministerio_update" on public.membro_ministerio;
create policy "membro_ministerio_update" on public.membro_ministerio
  for update to authenticated
  using (public.has_module_access(auth.uid(), 'membros_gerenciar'))
  with check (public.has_module_access(auth.uid(), 'membros_gerenciar'));

drop policy if exists "membro_ministerio_delete" on public.membro_ministerio;
create policy "membro_ministerio_delete" on public.membro_ministerio
  for delete to authenticated
  using (public.has_module_access(auth.uid(), 'membros_gerenciar'));

-- 2. Anotações ---------------------------------------------------------------

create table if not exists public.membro_anotacoes (
  id uuid primary key default gen_random_uuid(),
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  titulo text not null check (length(trim(titulo)) > 0),
  corpo text not null default '',
  autor_id uuid default auth.uid(),
  autor_nome text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists membro_anotacoes_cadastro_idx
  on public.membro_anotacoes (cadastro_id, created_at desc);
grant select, insert, update, delete on public.membro_anotacoes to authenticated;
grant all on public.membro_anotacoes to service_role;
alter table public.membro_anotacoes enable row level security;

drop trigger if exists membro_anotacoes_touch on public.membro_anotacoes;
create trigger membro_anotacoes_touch before update on public.membro_anotacoes
  for each row execute function public.touch_updated_at();

-- Anotação é da liderança: o próprio membro não lê.
drop policy if exists "membro_anotacoes_read" on public.membro_anotacoes;
create policy "membro_anotacoes_read" on public.membro_anotacoes
  for select to authenticated using (public.has_module_access(auth.uid(), 'membros'));

drop policy if exists "membro_anotacoes_insert" on public.membro_anotacoes;
create policy "membro_anotacoes_insert" on public.membro_anotacoes
  for insert to authenticated with check (
    public.has_module_access(auth.uid(), 'membros_gerenciar') and autor_id = auth.uid()
  );

-- Só quem escreveu (ou o admin) muda ou apaga a anotação.
drop policy if exists "membro_anotacoes_update" on public.membro_anotacoes;
create policy "membro_anotacoes_update" on public.membro_anotacoes
  for update to authenticated
  using (autor_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
  with check (autor_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "membro_anotacoes_delete" on public.membro_anotacoes;
create policy "membro_anotacoes_delete" on public.membro_anotacoes
  for delete to authenticated
  using (autor_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- 3. Documentos --------------------------------------------------------------

create table if not exists public.membro_documentos (
  id uuid primary key default gen_random_uuid(),
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  nome text not null,
  caminho text not null unique,
  tamanho bigint not null default 0,
  tipo_mime text,
  enviado_por uuid default auth.uid(),
  enviado_por_nome text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists membro_documentos_cadastro_idx
  on public.membro_documentos (cadastro_id, created_at desc);
grant select, insert, update, delete on public.membro_documentos to authenticated;
grant all on public.membro_documentos to service_role;
alter table public.membro_documentos enable row level security;

drop policy if exists "membro_documentos_read" on public.membro_documentos;
create policy "membro_documentos_read" on public.membro_documentos
  for select to authenticated using (public.has_module_access(auth.uid(), 'membros'));

drop policy if exists "membro_documentos_insert" on public.membro_documentos;
create policy "membro_documentos_insert" on public.membro_documentos
  for insert to authenticated
  with check (public.has_module_access(auth.uid(), 'membros_gerenciar'));

drop policy if exists "membro_documentos_delete" on public.membro_documentos;
create policy "membro_documentos_delete" on public.membro_documentos
  for delete to authenticated
  using (public.has_module_access(auth.uid(), 'membros_gerenciar'));

insert into storage.buckets (id, name, public)
values ('membros-documentos', 'membros-documentos', false)
on conflict (id) do nothing;

drop policy if exists "membros_documentos_read" on storage.objects;
create policy "membros_documentos_read" on storage.objects
  for select to authenticated using (
    bucket_id = 'membros-documentos'
    and public.has_module_access(auth.uid(), 'membros')
  );

drop policy if exists "membros_documentos_insert" on storage.objects;
create policy "membros_documentos_insert" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'membros-documentos'
    and public.has_module_access(auth.uid(), 'membros_gerenciar')
  );

drop policy if exists "membros_documentos_delete" on storage.objects;
create policy "membros_documentos_delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'membros-documentos'
    and public.has_module_access(auth.uid(), 'membros_gerenciar')
  );

-- 4. Exclusão de membro ------------------------------------------------------
-- A política "cadastros_admin_delete" (só admin) já existe desde a primeira
-- migração. Aqui só liberamos o que travava a exclusão.

alter table public.ebd_matriculas
  drop constraint if exists ebd_matriculas_cadastro_id_fkey,
  add constraint ebd_matriculas_cadastro_id_fkey
    foreign key (cadastro_id) references public.cadastros(id) on delete cascade;

alter table public.ebd_frequencia
  drop constraint if exists ebd_frequencia_cadastro_id_fkey,
  add constraint ebd_frequencia_cadastro_id_fkey
    foreign key (cadastro_id) references public.cadastros(id) on delete cascade;
