-- Alerta pastoral de ausência, etapa 1: EBD.
--
-- 1. Professores da classe (vários por classe), escolhidos entre os membros.
-- 2. A presença do professor entra na chamada (ebd_frequencia.papel).
-- 3. Cada classe define quantas faltas seguidas geram alerta (padrão 3).
-- 4. alertas_ausencia: o banco cria o alerta sozinho quando a chamada é salva
--    e a pessoa chega ao limite; resolve quando ela volta, quando alguém
--    registra contato no Cuidado pastoral ou quando um responsável resolve.
--    Quem vê: os professores da classe e quem tem "Ver acompanhamento".
--
-- A tabela de alertas já nasce genérica (origem 'ebd' ou 'atividade') para as
-- atividades fixas da etapa 2. Depende de 20261229180000. Pode rodar mais de
-- uma vez.

-- 1. Professores da classe -------------------------------------------------------
create table if not exists public.ebd_turma_professores (
  turma_id uuid not null references public.ebd_turmas(id) on delete cascade,
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (turma_id, cadastro_id)
);
create index if not exists ebd_turma_professores_cadastro_idx
  on public.ebd_turma_professores (cadastro_id);
grant select, insert, delete on public.ebd_turma_professores to authenticated;
grant all on public.ebd_turma_professores to service_role;
alter table public.ebd_turma_professores enable row level security;

drop policy if exists "ebd_turma_professores_read" on public.ebd_turma_professores;
create policy "ebd_turma_professores_read" on public.ebd_turma_professores
  for select to authenticated using (public.has_module_access(auth.uid(), 'ebd'));
drop policy if exists "ebd_turma_professores_insert" on public.ebd_turma_professores;
create policy "ebd_turma_professores_insert" on public.ebd_turma_professores
  for insert to authenticated with check (public.has_module_access(auth.uid(), 'ebd_turmas'));
drop policy if exists "ebd_turma_professores_delete" on public.ebd_turma_professores;
create policy "ebd_turma_professores_delete" on public.ebd_turma_professores
  for delete to authenticated using (public.has_module_access(auth.uid(), 'ebd_turmas'));

-- A conta logada é professora da classe?
create or replace function public.eh_professor_da_turma(_turma_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.ebd_turma_professores p
      join public.cadastros c on c.id = p.cadastro_id
     where p.turma_id = _turma_id and c.user_id = auth.uid()
  )
$$;
revoke all on function public.eh_professor_da_turma(uuid) from public, anon;
grant execute on function public.eh_professor_da_turma(uuid) to authenticated, service_role;

-- 2. Presença do professor na chamada ------------------------------------------------
alter table public.ebd_frequencia add column if not exists papel text not null default 'aluno';
alter table public.ebd_frequencia drop constraint if exists ebd_frequencia_papel_check;
alter table public.ebd_frequencia add constraint ebd_frequencia_papel_check
  check (papel in ('aluno', 'professor'));

-- 3. Limite de faltas por classe -------------------------------------------------------
alter table public.ebd_turmas add column if not exists faltas_para_alerta integer not null default 3;
alter table public.ebd_turmas drop constraint if exists ebd_turmas_faltas_para_alerta_check;
alter table public.ebd_turmas add constraint ebd_turmas_faltas_para_alerta_check
  check (faltas_para_alerta between 1 and 20);

-- 4. Alertas -------------------------------------------------------------------------
create table if not exists public.alertas_ausencia (
  id uuid primary key default gen_random_uuid(),
  cadastro_id uuid not null references public.cadastros(id) on delete cascade,
  cadastro_nome text not null default '',
  origem text not null check (origem in ('ebd', 'atividade')),
  referencia_id uuid not null,
  referencia_nome text not null default '',
  papel text not null default 'aluno',
  faltas integer not null,
  limite integer not null,
  desde date,
  ultima_falta date,
  status text not null default 'aberto' check (status in ('aberto', 'resolvido')),
  resolvido_motivo text,
  resolvido_em timestamptz,
  resolvido_por uuid,
  resolvido_por_nome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Um alerta aberto por pessoa em cada classe ou atividade.
create unique index if not exists alertas_ausencia_aberto_unico
  on public.alertas_ausencia (cadastro_id, origem, referencia_id) where status = 'aberto';
create index if not exists alertas_ausencia_status_idx
  on public.alertas_ausencia (status, created_at desc);
grant select on public.alertas_ausencia to authenticated;
grant all on public.alertas_ausencia to service_role;
alter table public.alertas_ausencia enable row level security;

drop trigger if exists alertas_ausencia_touch on public.alertas_ausencia;
create trigger alertas_ausencia_touch before update on public.alertas_ausencia
  for each row execute function public.touch_updated_at();

-- A conta pode ver este alerta? Liderança com Acompanhamento vê todos; o
-- professor vê os da sua classe, menos os sobre ele mesmo.
create or replace function public.alerta_visivel(_origem text, _referencia_id uuid, _cadastro_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_module_access(auth.uid(), 'analytics')
      or (
        _origem = 'ebd'
        and public.eh_professor_da_turma(_referencia_id)
        and not exists (
          select 1 from public.cadastros c where c.id = _cadastro_id and c.user_id = auth.uid()
        )
      )
$$;
revoke all on function public.alerta_visivel(text, uuid, uuid) from public, anon;
grant execute on function public.alerta_visivel(text, uuid, uuid) to authenticated, service_role;

drop policy if exists "alertas_ausencia_read" on public.alertas_ausencia;
create policy "alertas_ausencia_read" on public.alertas_ausencia
  for select to authenticated using (public.alerta_visivel(origem, referencia_id, cadastro_id));

-- Quem já viu cada alerta (para o contador do sino).
create table if not exists public.alerta_leituras (
  alerta_id uuid not null references public.alertas_ausencia(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  lido_em timestamptz not null default now(),
  primary key (alerta_id, user_id)
);
grant select, insert, delete on public.alerta_leituras to authenticated;
grant all on public.alerta_leituras to service_role;
alter table public.alerta_leituras enable row level security;

drop policy if exists "alerta_leituras_self" on public.alerta_leituras;
create policy "alerta_leituras_self" on public.alerta_leituras
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 5. Cálculo das faltas seguidas na EBD ----------------------------------------------------
-- Olha as chamadas da pessoa na classe, da mais recente para trás, e conta as
-- faltas até a primeira presença. Abre, atualiza ou resolve o alerta.
create or replace function public.ebd_avaliar_ausencia(_turma_id uuid, _cadastro_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limite integer;
  nome_turma text;
  seguidas integer;
  inicio date;
  fim date;
  papel_atual text;
  vinculado boolean;
begin
  select t.faltas_para_alerta, t.nome into v_limite, nome_turma
    from public.ebd_turmas t where t.id = _turma_id;
  if v_limite is null then
    return;
  end if;

  with ordenadas as (
    select f.data, f.presente, f.papel,
           sum(case when f.presente then 1 else 0 end)
             over (order by f.data desc rows unbounded preceding) as presencas_ate
      from public.ebd_frequencia f
     where f.turma_id = _turma_id and f.cadastro_id = _cadastro_id
  )
  select count(*), min(data), max(data)
    into seguidas, inicio, fim
    from ordenadas where presencas_ate = 0;

  select f.papel into papel_atual
    from public.ebd_frequencia f
   where f.turma_id = _turma_id and f.cadastro_id = _cadastro_id
   order by f.data desc limit 1;

  -- Quem saiu da classe (nem aluno nem professor) não gera alerta novo.
  vinculado := exists (
      select 1 from public.ebd_matriculas m where m.turma_id = _turma_id and m.cadastro_id = _cadastro_id
    ) or exists (
      select 1 from public.ebd_turma_professores p where p.turma_id = _turma_id and p.cadastro_id = _cadastro_id
    );

  if seguidas >= v_limite and vinculado then
    update public.alertas_ausencia
       set faltas = seguidas, limite = v_limite, desde = inicio,
           ultima_falta = fim, papel = coalesce(papel_atual, 'aluno'),
           referencia_nome = nome_turma
     where status = 'aberto' and origem = 'ebd'
       and referencia_id = _turma_id and cadastro_id = _cadastro_id;
    if not found then
      insert into public.alertas_ausencia
        (cadastro_id, cadastro_nome, origem, referencia_id, referencia_nome, papel,
         faltas, limite, desde, ultima_falta)
      select _cadastro_id, c.nome_completo, 'ebd', _turma_id, nome_turma,
             coalesce(papel_atual, 'aluno'), seguidas, v_limite, inicio, fim
        from public.cadastros c where c.id = _cadastro_id;
    end if;
  else
    update public.alertas_ausencia
       set status = 'resolvido',
           resolvido_motivo = case
             when not vinculado then 'saiu'
             when seguidas = 0 then 'voltou'
             else 'ajustado'
           end,
           resolvido_em = now()
     where status = 'aberto' and origem = 'ebd'
       and referencia_id = _turma_id and cadastro_id = _cadastro_id;
  end if;
end
$$;
revoke all on function public.ebd_avaliar_ausencia(uuid, uuid) from public, anon;
grant execute on function public.ebd_avaliar_ausencia(uuid, uuid) to service_role;

-- Toda chamada salva reavalia a pessoa.
create or replace function public.ebd_frequencia_alerta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.ebd_avaliar_ausencia(old.turma_id, old.cadastro_id);
    return old;
  end if;
  perform public.ebd_avaliar_ausencia(new.turma_id, new.cadastro_id);
  return new;
end
$$;
drop trigger if exists ebd_frequencia_alerta on public.ebd_frequencia;
create trigger ebd_frequencia_alerta
  after insert or update of presente or delete on public.ebd_frequencia
  for each row execute function public.ebd_frequencia_alerta();

-- Mudou o limite da classe: reavalia todos que têm chamada nela.
create or replace function public.ebd_turma_limite_alerta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  pessoa uuid;
begin
  for pessoa in
    select distinct f.cadastro_id from public.ebd_frequencia f where f.turma_id = new.id
  loop
    perform public.ebd_avaliar_ausencia(new.id, pessoa);
  end loop;
  return new;
end
$$;
drop trigger if exists ebd_turma_limite_alerta on public.ebd_turmas;
create trigger ebd_turma_limite_alerta
  after update of faltas_para_alerta on public.ebd_turmas
  for each row when (old.faltas_para_alerta is distinct from new.faltas_para_alerta)
  execute function public.ebd_turma_limite_alerta();

-- Saiu da classe (matrícula ou professor removido): o alerta aberto se resolve.
create or replace function public.ebd_vinculo_removido_alerta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ebd_avaliar_ausencia(old.turma_id, old.cadastro_id);
  return old;
end
$$;
drop trigger if exists ebd_matricula_removida_alerta on public.ebd_matriculas;
create trigger ebd_matricula_removida_alerta
  after delete on public.ebd_matriculas
  for each row execute function public.ebd_vinculo_removido_alerta();
drop trigger if exists ebd_professor_removido_alerta on public.ebd_turma_professores;
create trigger ebd_professor_removido_alerta
  after delete on public.ebd_turma_professores
  for each row execute function public.ebd_vinculo_removido_alerta();

-- 6. Resolver um alerta pela tela ---------------------------------------------------------
create or replace function public.alerta_resolver(_alerta_id uuid, _motivo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  alvo public.alertas_ausencia;
begin
  select * into alvo from public.alertas_ausencia where id = _alerta_id;
  if alvo.id is null or not public.alerta_visivel(alvo.origem, alvo.referencia_id, alvo.cadastro_id) then
    raise exception 'Alerta não encontrado.' using errcode = '42501';
  end if;
  update public.alertas_ausencia
     set status = 'resolvido',
         resolvido_motivo = coalesce(nullif(trim(_motivo), ''), 'manual'),
         resolvido_em = now(),
         resolvido_por = auth.uid(),
         resolvido_por_nome = public.nome_da_conta()
   where id = _alerta_id and status = 'aberto';
end
$$;
revoke all on function public.alerta_resolver(uuid, text) from public, anon;
grant execute on function public.alerta_resolver(uuid, text) to authenticated, service_role;

-- 7. Contato do Cuidado pastoral resolve os alertas da pessoa ---------------------------
-- Mesmo corpo de 20261229170000, com a resolução dos alertas no fim.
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
    raise exception 'Sua conta não tem acesso ao Acompanhamento.' using errcode = '42501';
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

  update public.alertas_ausencia
     set status = 'resolvido', resolvido_motivo = 'contato', resolvido_em = now(),
         resolvido_por = auth.uid(), resolvido_por_nome = quem
   where cadastro_id = _cadastro_id and status = 'aberto';

  return linha;
end
$$;
revoke all on function public.cuidado_registrar_contato(uuid, text, text, text) from public, anon;
grant execute on function public.cuidado_registrar_contato(uuid, text, text, text)
  to authenticated, service_role;

-- 8. Alertas de quem já está em sequência de faltas hoje --------------------------------
do $$
declare
  par record;
begin
  for par in
    select distinct f.turma_id, f.cadastro_id from public.ebd_frequencia f
  loop
    perform public.ebd_avaliar_ausencia(par.turma_id, par.cadastro_id);
  end loop;
end
$$;
