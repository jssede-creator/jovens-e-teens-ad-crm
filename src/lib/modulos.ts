import type { ModuleKey } from "@/lib/nav";

/**
 * Permissões oferecidas na tela de Configurações, agrupadas por área.
 *
 * `detalhe` explica, em linguagem simples, o que a permissão libera; aparece
 * em Papéis e permissões. Ao criar ou mudar uma permissão, atualize também o
 * detalhe e, se houver acesso por vínculo (professor, responsável...), a nota
 * do grupo em NOTAS_GRUPO.
 */
export const MODULOS: { chave: ModuleKey; rotulo: string; grupo: string; detalhe: string }[] = [
  {
    chave: "membros",
    rotulo: "Ver membros",
    grupo: "Membros",
    detalhe: "Abre o painel e a lista de membros, com a ficha de cada pessoa (dados e histórico).",
  },
  {
    chave: "membros_gerenciar",
    rotulo: "Gerenciar membros",
    grupo: "Membros",
    detalhe: "Cadastra, edita e exclui membros. Precisa de “Ver membros” para abrir a lista.",
  },
  {
    chave: "congregacoes",
    rotulo: "Ver congregações",
    grupo: "Congregações",
    detalhe: "Abre o painel e a lista de congregações.",
  },
  {
    chave: "congregacoes_gerenciar",
    rotulo: "Gerenciar congregações",
    grupo: "Congregações",
    detalhe: "Cadastra, edita e exclui congregações.",
  },
  {
    chave: "ebd",
    rotulo: "Ver EBD",
    grupo: "EBD",
    detalhe: "Abre o painel da EBD, as classes com alunos e frequência, e as aulas cadastradas.",
  },
  {
    chave: "ebd_turmas",
    rotulo: "Gerenciar turmas e aulas",
    grupo: "EBD",
    detalhe:
      "Cria e edita classes e aulas, define os professores de cada classe e quantas faltas seguidas geram alerta.",
  },
  {
    chave: "ebd_chamada",
    rotulo: "Fazer chamada",
    grupo: "EBD",
    detalhe:
      "Registra a presença de alunos e professores nas aulas. A chamada alimenta o alerta de faltas seguidas.",
  },
  {
    chave: "atividades",
    rotulo: "Ver atividades fixas",
    grupo: "Atividades fixas",
    detalhe:
      "Mostra o menu Atividades fixas com todas as atividades (oração, ensaio, célula...), integrantes e frequência, e as atividades no Calendário.",
  },
  {
    chave: "atividades_gerenciar",
    rotulo: "Criar e gerenciar atividades fixas",
    grupo: "Atividades fixas",
    detalhe:
      "Cria, edita e pausa atividades, define responsáveis e faz a chamada de qualquer atividade. Também cria, desativa e exclui tipos de atividade (só exclui tipos que nenhuma atividade usa).",
  },
  {
    chave: "calendario",
    rotulo: "Ver calendário",
    grupo: "Calendário",
    detalhe:
      "Abre o Calendário. Cada tipo de item (aulas, eventos, papo reto, atividades) só aparece para quem também tem a permissão daquela área.",
  },
  {
    chave: "papo_reto",
    rotulo: "Usar papo reto",
    grupo: "Papo reto",
    detalhe: "Agenda conversas nos horários livres e acompanha os próprios agendamentos.",
  },
  {
    chave: "papo_reto_gerenciar",
    rotulo: "Responder papo reto",
    grupo: "Papo reto",
    detalhe:
      "Cadastra horários de atendimento e aprova, recusa ou conclui agendamentos. Anotações das conversas exigem também “Ver anotações pastorais”.",
  },
  {
    chave: "projetos",
    rotulo: "Ver projetos",
    grupo: "Projetos",
    detalhe: "Abre o quadro, as tarefas e o cronograma dos projetos.",
  },
  {
    chave: "projetos_gerenciar",
    rotulo: "Gerenciar projetos",
    grupo: "Projetos",
    detalhe: "Cria, edita, arquiva e exclui projetos e tarefas.",
  },
  {
    chave: "eventos",
    rotulo: "Ver eventos e reservar vaga",
    grupo: "Eventos",
    detalhe: "Vê os eventos publicados e faz a própria inscrição.",
  },
  {
    chave: "eventos_gerenciar",
    rotulo: "Criar e gerenciar eventos",
    grupo: "Eventos",
    detalhe:
      "Cria e edita eventos, aprova inscrições, faz o check-in (QR code e inscrição na hora) e vê o relatório de participação.",
  },
  {
    chave: "analytics",
    rotulo: "Ver acompanhamento (panorama, engajamento e cuidado)",
    grupo: "Acompanhamento",
    detalhe:
      "Abre Panorama, Engajamento por pessoa e Cuidado pastoral, registra contatos e vê todos os alertas de ausência (EBD e atividades fixas).",
  },
  {
    chave: "anotacoes_pastorais",
    rotulo: "Ver anotações pastorais (ficha do membro e Papo reto)",
    grupo: "Sigilo pastoral",
    detalhe:
      "Lê e escreve anotações na ficha do membro e nas conversas do Papo reto, e vê as observações dos contatos de cuidado. Só o autor (ou um administrador) edita ou apaga uma anotação.",
  },
  {
    chave: "arquivos",
    rotulo: "Ver arquivos",
    grupo: "Arquivos",
    detalhe: "Abre e baixa os arquivos compartilhados.",
  },
  {
    chave: "arquivos_gerenciar",
    rotulo: "Enviar e excluir arquivos",
    grupo: "Arquivos",
    detalhe: "Envia arquivos novos e exclui os existentes.",
  },
  {
    chave: "suporte",
    rotulo: "Ver suporte e histórico",
    grupo: "Sistema",
    detalhe: "Abre a Ajuda e a Auditoria (histórico do que foi feito no CRM e por quem).",
  },
  {
    chave: "configuracoes",
    rotulo: "Abrir configurações",
    grupo: "Sistema",
    detalhe:
      "Abre Usuários, Papéis e permissões e Sistema. Só administradores mudam papéis e permissões; os demais veem em modo leitura.",
  },
];

/**
 * Acessos que não dependem de permissão, por grupo: vêm de um vínculo (ser
 * professor da classe, responsável da atividade) ou de uma regra de sigilo.
 */
export const NOTAS_GRUPO: Record<string, string> = {
  EBD: "Professores de uma classe recebem os alertas de faltas dos alunos dela, mesmo sem “Ver acompanhamento”. Ninguém vê alerta sobre si mesmo, exceto quem tem “Ver acompanhamento”.",
  "Atividades fixas":
    "Responsáveis de uma atividade abrem a página dela, fazem a chamada, incluem e removem integrantes e recebem os alertas de faltas, mesmo sem estas permissões. Sem “Ver atividades fixas”, porém, o item não aparece no menu nem no Calendário.",
  "Papo reto": "Quem agendou uma conversa nunca vê as anotações pastorais sobre ela.",
  "Sigilo pastoral":
    "Nem quem tem “Gerenciar membros” ou “Responder papo reto” lê as anotações sem esta permissão. A auditoria registra só que houve uma anotação, nunca o conteúdo.",
  Sistema: "Administradores têm todas as permissões, independentemente dos papéis.",
};
