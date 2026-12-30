-- Arquivamento de projetos.
-- Um projeto concluído há mais de 30 dias sai do quadro e vai para "Arquivados".
-- Também dá para arquivar e desarquivar à mão. Pode rodar mais de uma vez.

alter table public.projetos
  add column if not exists concluido_em timestamptz,
  add column if not exists arquivado_em timestamptz;

-- Projetos que já estavam concluídos contam a partir da última alteração.
update public.projetos
   set concluido_em = updated_at
 where status = 'concluido' and concluido_em is null;

create index if not exists projetos_arquivado_em_idx on public.projetos (arquivado_em);

-- Marca quando o projeto entrou em "Concluído" e limpa ao sair de lá.
create or replace function public.projetos_marcar_conclusao()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'concluido' then
    if tg_op = 'INSERT' or old.status is distinct from 'concluido' then
      new.concluido_em := now();
    end if;
  else
    new.concluido_em := null;
  end if;
  return new;
end;
$$;

drop trigger if exists projetos_marcar_conclusao on public.projetos;
create trigger projetos_marcar_conclusao
  before insert or update of status on public.projetos
  for each row execute function public.projetos_marcar_conclusao();

-- Arquiva os concluídos há mais de 30 dias. O quadro chama ao abrir, então
-- qualquer pessoa com acesso a Projetos mantém o quadro limpo.
create or replace function public.arquivar_projetos_concluidos()
returns integer
language sql
security definer
set search_path = public
as $$
  with arquivados as (
    update public.projetos
       set arquivado_em = now()
     where status = 'concluido'
       and arquivado_em is null
       and concluido_em < now() - interval '30 days'
       and (auth.uid() is null or public.has_module_access(auth.uid(), 'projetos'))
    returning 1
  )
  select count(*)::integer from arquivados;
$$;

revoke all on function public.arquivar_projetos_concluidos() from public, anon;
grant execute on function public.arquivar_projetos_concluidos() to authenticated, service_role;
