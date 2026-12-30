-- Área de visitantes.
--
-- O visitante entra de dois jeitos:
--   * pelo QR code do culto: um formulário público (sem conta) que só aceita
--     envios com um código válido, gerado pela recepção para aquele culto;
--   * pela recepção, que registra na hora.
-- Daí o CRM acompanha os passos: novo → contatado → voltou → em
-- acompanhamento → integrado (vinculado a um cadastro de membro). Quem volta
-- e usa o QR de novo é reconhecido pelo WhatsApp: vira "voltou", sem
-- duplicar.
--
-- Permissão nova: "visitantes" (Recepção de visitantes). O formulário
-- público não lê dado nenhum: só grava, por uma função que confere o código.
--
-- Depende de 20261230120000_pedidos_oracao.sql (lista de permissões). Pode
-- rodar mais de uma vez.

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
    'projetos','projetos_gerenciar',
    'arquivos','arquivos_gerenciar',
    'eventos','eventos_gerenciar',
    'analytics',
    'anotacoes_pastorais',
    'suporte',
    'configuracoes'
  ));

insert into public.papel_permissoes (papel_id, module_key)
select p.id, 'visitantes'
  from public.papeis p
 where p.nome in ('Administrador', 'Liderança')
on conflict do nothing;

-- 2. Tabelas ------------------------------------------------------------------------
-- Códigos do QR: um por culto, com validade. O formulário só aceita códigos ativos.
create table if not exists public.visita_codigos (
  codigo text primary key check (codigo ~ '^[A-Z2-9]{8}$'),
  rotulo text not null check (length(trim(rotulo)) > 0),
  congregacao_id uuid references public.congregacoes(id) on delete set null,
  valido_ate timestamptz not null,
  ativo boolean not null default true,
  usos integer not null default 0,
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.visitantes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  -- Só dígitos, com DDD. Vazio quando a recepção não pegou o número.
  telefone text not null default '' check (telefone ~ '^[0-9]{0,13}$'),
  faixa_idade text check (faixa_idade in ('12-17', '18-25', '26+')),
  como_conheceu text,
  quer_contato boolean not null default true,
  lgpd_aceito boolean not null default false,
  responsavel_legal_nome text,
  responsavel_legal_telefone text,
  congregacao_id uuid references public.congregacoes(id) on delete set null,
  origem text not null default 'recepcao' check (origem in ('qr', 'recepcao')),
  etapa text not null default 'novo'
    check (etapa in ('novo', 'contatado', 'voltou', 'acompanhamento', 'integrado', 'arquivado')),
  -- Líder ou padrinho que acompanha o visitante.
  padrinho_cadastro_id uuid references public.cadastros(id) on delete set null,
  -- Cadastro de membro, quando o visitante se integra.
  cadastro_id uuid references public.cadastros(id) on delete set null,
  primeira_visita date not null default (now() at time zone 'America/Sao_Paulo')::date,
  ultima_visita date not null default (now() at time zone 'America/Sao_Paulo')::date,
  visitas integer not null default 1,
  ultimo_contato_em timestamptz,
  observacao text,
  registrado_por uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists visitantes_telefone_unico
  on public.visitantes (telefone) where telefone <> '';
create index if not exists visitantes_etapa_idx on public.visitantes (etapa, ultima_visita desc);

create table if not exists public.visitante_visitas (
  id uuid primary key default gen_random_uuid(),
  visitante_id uuid not null references public.visitantes(id) on delete cascade,
  data date not null,
  origem text not null default 'recepcao' check (origem in ('qr', 'recepcao')),
  created_at timestamptz not null default now(),
  unique (visitante_id, data)
);

create table if not exists public.visitante_contatos (
  id uuid primary key default gen_random_uuid(),
  visitante_id uuid not null references public.visitantes(id) on delete cascade,
  canal text not null check (canal in ('whatsapp', 'ligacao', 'pessoalmente', 'visita', 'outro')),
  observacao text,
  autor_id uuid default auth.uid(),
  autor_nome text,
  created_at timestamptz not null default now()
);

drop trigger if exists visitantes_touch on public.visitantes;
create trigger visitantes_touch before update on public.visitantes
  for each row execute function public.touch_updated_at();

grant select, insert, update, delete on public.visita_codigos to authenticated;
grant select, insert, update, delete on public.visitantes to authenticated;
grant select, insert, update, delete on public.visitante_visitas to authenticated;
grant select, insert, update, delete on public.visitante_contatos to authenticated;
grant all on public.visita_codigos, public.visitantes, public.visitante_visitas,
  public.visitante_contatos to service_role;

alter table public.visita_codigos enable row level security;
alter table public.visitantes enable row level security;
alter table public.visitante_visitas enable row level security;
alter table public.visitante_contatos enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['visita_codigos', 'visitantes', 'visitante_visitas', 'visitante_contatos']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_recepcao', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (public.has_module_access(auth.uid(), ''visitantes''))
         with check (public.has_module_access(auth.uid(), ''visitantes''))',
      t || '_recepcao', t);
  end loop;
end
$$;

-- 3. Contagem de visitas e passo "voltou" --------------------------------------------------
create or replace function public.visitante_recalcular(_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  total integer;
  primeira date;
  ultima date;
begin
  select count(*), min(data), max(data) into total, primeira, ultima
    from public.visitante_visitas where visitante_id = _id;
  if total = 0 then
    return;
  end if;
  update public.visitantes
     set visitas = total,
         primeira_visita = primeira,
         ultima_visita = ultima,
         etapa = case when total >= 2 and etapa in ('novo', 'contatado', 'arquivado') then 'voltou' else etapa end
   where id = _id;
end
$$;
revoke all on function public.visitante_recalcular(uuid) from public, anon, authenticated;
grant execute on function public.visitante_recalcular(uuid) to service_role;

create or replace function public.visitante_visita_alterada()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.visitante_recalcular(coalesce(new.visitante_id, old.visitante_id));
  return null;
end
$$;
drop trigger if exists visitante_visita_alterada on public.visitante_visitas;
create trigger visitante_visita_alterada
  after insert or delete on public.visitante_visitas
  for each row execute function public.visitante_visita_alterada();

-- 4. Registro (comum ao QR e à recepção) ---------------------------------------------------
-- Reconhece pelo telefone: quem já existe ganha uma visita nova; senão, cria.
-- Devolve 'novo' ou 'voltou'.
create or replace function public.visitante_gravar(
  _nome text, _telefone text, _faixa text, _como text, _quer_contato boolean,
  _lgpd boolean, _resp_nome text, _resp_tel text, _congregacao_id uuid, _origem text,
  _data date
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  tel text := regexp_replace(coalesce(_telefone, ''), '[^0-9]', '', 'g');
  existente uuid;
  novo uuid;
begin
  if length(trim(coalesce(_nome, ''))) < 2 then
    raise exception 'Escreva o nome.' using errcode = '22023';
  end if;
  if tel <> '' and (length(tel) < 10 or length(tel) > 13) then
    raise exception 'WhatsApp inválido: use DDD e número.' using errcode = '22023';
  end if;
  if _faixa = '12-17' and (length(trim(coalesce(_resp_nome, ''))) < 2
      or length(regexp_replace(coalesce(_resp_tel, ''), '[^0-9]', '', 'g')) < 10) then
    raise exception 'Para menores de 18 anos, informe o nome e o WhatsApp de um responsável.'
      using errcode = '22023';
  end if;

  if tel <> '' then
    select id into existente from public.visitantes where telefone = tel;
  end if;

  if existente is not null then
    insert into public.visitante_visitas (visitante_id, data, origem)
    values (existente, _data, _origem)
    on conflict (visitante_id, data) do nothing;
    if not found then
      return 'mesmo_dia';
    end if;
    return 'voltou';
  end if;

  insert into public.visitantes
    (nome, telefone, faixa_idade, como_conheceu, quer_contato, lgpd_aceito,
     responsavel_legal_nome, responsavel_legal_telefone, congregacao_id, origem,
     primeira_visita, ultima_visita, registrado_por)
  values
    (trim(_nome), tel, nullif(_faixa, ''), nullif(trim(coalesce(_como, '')), ''),
     coalesce(_quer_contato, true), coalesce(_lgpd, false),
     nullif(trim(coalesce(_resp_nome, '')), ''),
     nullif(regexp_replace(coalesce(_resp_tel, ''), '[^0-9]', '', 'g'), ''),
     _congregacao_id, _origem, _data, _data, auth.uid())
  returning id into novo;
  insert into public.visitante_visitas (visitante_id, data, origem) values (novo, _data, _origem);
  return 'novo';
end
$$;
revoke all on function public.visitante_gravar(text, text, text, text, boolean, boolean, text, text, uuid, text, date)
  from public, anon, authenticated;
grant execute on function public.visitante_gravar(text, text, text, text, boolean, boolean, text, text, uuid, text, date)
  to service_role;

-- Formulário público do QR code: o que a tela mostra no topo.
create or replace function public.visita_formulario(_codigo text)
returns table (rotulo text, congregacao text, valido boolean)
language sql
stable
security definer
set search_path = public
as $$
  select c.rotulo, g.nome,
         c.ativo and c.valido_ate > now() and c.usos < 500
    from public.visita_codigos c
    left join public.congregacoes g on g.id = c.congregacao_id
   where c.codigo = upper(trim(_codigo))
$$;
revoke all on function public.visita_formulario(text) from public;
grant execute on function public.visita_formulario(text) to anon, authenticated, service_role;

-- Envio do formulário público. _site é um campo escondido: robôs preenchem,
-- pessoas não; com ele preenchido, finge que deu certo e não grava.
create or replace function public.visita_registrar(
  _codigo text, _nome text, _telefone text, _faixa text, _como text,
  _quer_contato boolean, _lgpd boolean, _resp_nome text, _resp_tel text, _site text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  cod public.visita_codigos%rowtype;
  recentes integer;
  resultado text;
begin
  if length(coalesce(_site, '')) > 0 then
    return 'novo';
  end if;

  select * into cod from public.visita_codigos where codigo = upper(trim(_codigo)) for update;
  if not found or not cod.ativo or cod.valido_ate <= now() or cod.usos >= 500 then
    raise exception 'Este QR code expirou. Peça o novo na recepção.' using errcode = '22023';
  end if;
  if not coalesce(_lgpd, false) then
    raise exception 'Para enviar, autorize o uso dos seus dados.' using errcode = '22023';
  end if;
  if length(regexp_replace(coalesce(_telefone, ''), '[^0-9]', '', 'g')) < 10 then
    raise exception 'Informe seu WhatsApp com DDD.' using errcode = '22023';
  end if;

  -- Freio contra envio em massa: no máximo 30 envios por minuto pelo QR.
  select count(*) into recentes
    from public.visitante_visitas v
   where v.origem = 'qr' and v.created_at > now() - interval '1 minute';
  if recentes >= 30 then
    raise exception 'Muitos envios agora. Tente de novo em um minuto.' using errcode = '22023';
  end if;

  resultado := public.visitante_gravar(
    _nome, _telefone, _faixa, _como, _quer_contato, _lgpd, _resp_nome, _resp_tel,
    cod.congregacao_id, 'qr', (now() at time zone 'America/Sao_Paulo')::date);
  update public.visita_codigos set usos = usos + 1 where codigo = cod.codigo;
  return resultado;
end
$$;
revoke all on function public.visita_registrar(text, text, text, text, text, boolean, boolean, text, text, text) from public;
grant execute on function public.visita_registrar(text, text, text, text, text, boolean, boolean, text, text, text)
  to anon, authenticated, service_role;

-- Registro pela recepção (pode ser de outra data, para lançar depois).
create or replace function public.visitante_registrar(
  _nome text, _telefone text, _faixa text, _como text, _quer_contato boolean,
  _resp_nome text, _resp_tel text, _congregacao_id uuid, _data date
)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_module_access(auth.uid(), 'visitantes') then
    raise exception 'Sua conta não tem a permissão de recepção de visitantes.' using errcode = '42501';
  end if;
  return public.visitante_gravar(
    _nome, _telefone, _faixa, _como, _quer_contato, true, _resp_nome, _resp_tel,
    _congregacao_id, 'recepcao',
    coalesce(_data, (now() at time zone 'America/Sao_Paulo')::date));
end
$$;
revoke all on function public.visitante_registrar(text, text, text, text, boolean, text, text, uuid, date) from public, anon;
grant execute on function public.visitante_registrar(text, text, text, text, boolean, text, text, uuid, date)
  to authenticated, service_role;

-- 5. Contato registrado: guarda quem fez e avança "novo" para "contatado" --------------------
create or replace function public.visitante_registrar_contato(_id uuid, _canal text, _observacao text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  meu_nome text;
begin
  if not public.has_module_access(auth.uid(), 'visitantes') then
    raise exception 'Sua conta não tem a permissão de recepção de visitantes.' using errcode = '42501';
  end if;
  select coalesce(c.nome_completo, u.raw_user_meta_data ->> 'nome', u.email) into meu_nome
    from auth.users u
    left join public.cadastros c on c.user_id = u.id
   where u.id = auth.uid()
   limit 1;
  insert into public.visitante_contatos (visitante_id, canal, observacao, autor_id, autor_nome)
  values (_id, _canal, nullif(trim(coalesce(_observacao, '')), ''), auth.uid(), meu_nome);
  update public.visitantes
     set ultimo_contato_em = now(),
         etapa = case when etapa = 'novo' then 'contatado' else etapa end
   where id = _id;
end
$$;
revoke all on function public.visitante_registrar_contato(uuid, text, text) from public, anon;
grant execute on function public.visitante_registrar_contato(uuid, text, text) to authenticated, service_role;

-- 6. Código novo para o QR do culto --------------------------------------------------------
create or replace function public.visita_gerar_codigo(_rotulo text, _congregacao_id uuid, _horas integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  novo text;
  i integer;
begin
  if not public.has_module_access(auth.uid(), 'visitantes') then
    raise exception 'Sua conta não tem a permissão de recepção de visitantes.' using errcode = '42501';
  end if;
  loop
    novo := '';
    for i in 1..8 loop
      novo := novo || substr(alfabeto, 1 + floor(random() * length(alfabeto))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.visita_codigos where codigo = novo);
  end loop;
  insert into public.visita_codigos (codigo, rotulo, congregacao_id, valido_ate)
  values (novo, coalesce(nullif(trim(_rotulo), ''), 'Culto'), _congregacao_id,
          now() + make_interval(hours => greatest(1, least(coalesce(_horas, 6), 72))));
  return novo;
end
$$;
revoke all on function public.visita_gerar_codigo(text, uuid, integer) from public, anon;
grant execute on function public.visita_gerar_codigo(text, uuid, integer) to authenticated, service_role;

-- 7. Lista da recepção, com os nomes do padrinho, do cadastro e da congregação ---------------
-- Por função: quem tem a recepção nem sempre pode ler a tabela de cadastros.
create or replace function public.visitantes_listar()
returns table (
  id uuid, nome text, telefone text, faixa_idade text, como_conheceu text,
  quer_contato boolean, responsavel_legal_nome text, responsavel_legal_telefone text,
  congregacao_id uuid, congregacao text, origem text, etapa text,
  padrinho_cadastro_id uuid, padrinho_nome text, cadastro_id uuid, cadastro_nome text,
  primeira_visita date, ultima_visita date, visitas integer, ultimo_contato_em timestamptz,
  observacao text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_module_access(auth.uid(), 'visitantes') then
    raise exception 'Sua conta não tem a permissão de recepção de visitantes.' using errcode = '42501';
  end if;
  return query
    select v.id, v.nome, v.telefone, v.faixa_idade, v.como_conheceu, v.quer_contato,
           v.responsavel_legal_nome, v.responsavel_legal_telefone, v.congregacao_id, g.nome,
           v.origem, v.etapa, v.padrinho_cadastro_id, p.nome_completo, v.cadastro_id,
           c.nome_completo, v.primeira_visita, v.ultima_visita, v.visitas,
           v.ultimo_contato_em, v.observacao, v.created_at
      from public.visitantes v
      left join public.congregacoes g on g.id = v.congregacao_id
      left join public.cadastros p on p.id = v.padrinho_cadastro_id
      left join public.cadastros c on c.id = v.cadastro_id
     order by v.ultima_visita desc, v.created_at desc;
end
$$;
revoke all on function public.visitantes_listar() from public, anon;
grant execute on function public.visitantes_listar() to authenticated, service_role;

-- Busca de membros para escolher o padrinho ou vincular o cadastro.
create or replace function public.visitante_buscar_cadastros(_busca text)
returns table (id uuid, nome text, telefone text, congregacao text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  termo text := trim(coalesce(_busca, ''));
  digitos text := regexp_replace(coalesce(_busca, ''), '[^0-9]', '', 'g');
begin
  if not public.has_module_access(auth.uid(), 'visitantes') then
    raise exception 'Sua conta não tem a permissão de recepção de visitantes.' using errcode = '42501';
  end if;
  if length(termo) < 2 then
    return;
  end if;
  return query
    select c.id, c.nome_completo, c.telefone, g.nome
      from public.cadastros c
      left join public.congregacoes g on g.id = c.congregacao_id
     where c.nome_completo ilike '%' || termo || '%'
        or (length(digitos) >= 4
            and regexp_replace(c.telefone, '[^0-9]', '', 'g') like '%' || digitos || '%')
     order by c.nome_completo
     limit 12;
end
$$;
revoke all on function public.visitante_buscar_cadastros(text) from public, anon;
grant execute on function public.visitante_buscar_cadastros(text) to authenticated, service_role;
