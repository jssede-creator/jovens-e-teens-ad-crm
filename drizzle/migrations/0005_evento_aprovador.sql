-- Aprovador por evento.
-- Em evento com taxa, quem cria o evento escolhe a pessoa que confere o PIX e
-- aprova as inscrições. Sem aprovador escolhido, vale a regra antiga: qualquer
-- pessoa com "Gerenciar eventos" aprova. Evento gratuito continua inscrevendo
-- na hora. Pode rodar mais de uma vez.

alter table public.eventos
  add column if not exists aprovador_id uuid,
  add column if not exists aprovador_nome text;

-- Quem pode aprovar (ou desfazer a aprovação de) inscrições deste evento.
create or replace function public.pode_aprovar_inscricao(_evento_id uuid)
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
          e.aprovador_id = auth.uid()
          or (e.aprovador_id is null and public.has_module_access(auth.uid(), 'eventos_gerenciar'))
        )
    )
$$;
revoke all on function public.pode_aprovar_inscricao(uuid) from public, anon;
grant execute on function public.pode_aprovar_inscricao(uuid) to authenticated, service_role;

-- O aprovador enxerga o evento e as inscrições dele, mesmo sem gerenciar eventos.
drop policy if exists "eventos_aprovador_read" on public.eventos;
create policy "eventos_aprovador_read" on public.eventos
  for select to authenticated using (aprovador_id = auth.uid());

drop policy if exists "inscricoes_aprovador_read" on public.evento_inscricoes;
create policy "inscricoes_aprovador_read" on public.evento_inscricoes
  for select to authenticated using (
    exists (
      select 1 from public.eventos e
      where e.id = evento_inscricoes.evento_id and e.aprovador_id = auth.uid()
    )
  );

drop policy if exists "inscricoes_aprovador_update" on public.evento_inscricoes;
create policy "inscricoes_aprovador_update" on public.evento_inscricoes
  for update to authenticated
  using (
    exists (
      select 1 from public.eventos e
      where e.id = evento_inscricoes.evento_id and e.aprovador_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.eventos e
      where e.id = evento_inscricoes.evento_id and e.aprovador_id = auth.uid()
    )
  );

-- Trava de atualização: o pagamento só muda pelas mãos de quem pode aprovar.
create or replace function public.evento_inscricao_ao_atualizar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Sem usuário (migrações, service role) ou vindo de outro gatilho (mudança
  -- de taxa do evento): o próprio banco está ajustando, pode tudo.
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

  return new;
end
$$;
