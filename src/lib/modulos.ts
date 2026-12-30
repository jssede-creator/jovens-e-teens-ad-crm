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
    detalhe:
      "Abre o painel e a lista de membros, com a ficha de cada pessoa (dados e histórico). Também mostra os aniversariantes de todos na tela inicial e no sino.",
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
      "Cria, edita e pausa atividades, define responsáveis, faz a chamada e monta a escala de qualquer atividade. Também cuida dos tipos de atividade e das funções de escala (Recepção, Louvor, Músicos...); só exclui tipos e funções que ainda não foram usados.",
  },
  {
    chave: "calendario",
    rotulo: "Ver calendário",
    grupo: "Calendário",
    detalhe:
      "Abre o Calendário. Cada tipo de item (aulas, eventos, papo reto, atividades) só aparece para quem também tem a permissão daquela área. As escalas da própria pessoa aparecem sempre.",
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
    chave: "oracao_intercessao",
    rotulo: "Equipe de intercessão (orar pelos pedidos)",
    grupo: "Pedidos de oração",
    detalhe:
      "Abre Pedidos de oração › Interceder: vê os pedidos enviados à equipe de intercessão e marca “Estou orando”. Pedidos anônimos aparecem sem o nome. Pedidos sigilosos (só para a liderança) nunca aparecem aqui.",
  },
  {
    chave: "lojinha_gerenciar",
    rotulo: "Gerenciar lojinha",
    grupo: "Lojinha",
    detalhe:
      "Abre Lojinha › Produtos e Lojinha › Vendas: cadastra e edita produtos, fotos, tamanhos e estoque, tira da vitrine e exclui; separa, entrega e cancela reservas; registra vendas no caixa (com a forma de pagamento) e cancela vendas, devolvendo os itens ao estoque. Vê o histórico e o total vendido. Também recebe no sino as reservas novas.",
  },
  {
    chave: "visitantes",
    rotulo: "Recepção de visitantes",
    grupo: "Visitantes",
    detalhe:
      "Abre Acompanhamento › Visitantes: gera o QR code do culto, registra visitantes, vê nome, WhatsApp e idade de cada um, manda as boas-vindas, registra contatos e visitas, define o padrinho, liga o visitante ao cadastro de membro, arquiva e exclui. Também mostra no sino quem está sem contato há mais de 48 horas ou não volta há 3 semanas. A busca de padrinho mostra nome, telefone e congregação dos membros, mesmo sem “Ver membros”.",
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
      "Lê e escreve anotações na ficha do membro e nas conversas do Papo reto, e vê as observações dos contatos de cuidado. Só o autor (ou um administrador) edita ou apaga uma anotação. Também vê todos os pedidos de oração, inclusive os sigilosos e o nome de quem pediu anonimato à equipe.",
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
  EBD: "Professores de uma classe recebem os alertas de faltas e veem os aniversariantes dos alunos dela, mesmo sem “Ver acompanhamento”. Ninguém vê alerta sobre si mesmo, exceto quem tem “Ver acompanhamento”.",
  "Atividades fixas":
    "Responsáveis de uma atividade abrem a página dela, fazem a chamada, montam as escalas, incluem e removem integrantes, recebem os alertas de faltas e as recusas de escala e veem os aniversariantes dos integrantes, mesmo sem estas permissões. Sem “Ver atividades fixas”, porém, o item não aparece no menu nem no Calendário. Escalas: qualquer pessoa escalada vê as próprias escalas e a equipe do dia (tela inicial, sino, Minhas escalas e Calendário) e confirma ou avisa que não pode, sem precisar de permissão.",
  "Papo reto": "Quem agendou uma conversa nunca vê as anotações pastorais sobre ela.",
  "Sigilo pastoral":
    "Nem quem tem “Gerenciar membros” ou “Responder papo reto” lê as anotações sem esta permissão. A auditoria registra só que houve uma anotação, nunca o conteúdo.",
  "Pedidos de oração":
    "Qualquer pessoa com conta pede oração, sem precisar de permissão, e escolhe: só a liderança pastoral (sigiloso, visto por quem tem “Ver anotações pastorais”) ou a equipe de intercessão, com opção de anonimato para a equipe. Só quem pediu marca o pedido como respondido ou o encerra.",
  Lojinha:
    "O catálogo é de todos: qualquer pessoa com conta vê os produtos da vitrine, reserva e cancela as próprias reservas, sem precisar de permissão. A reserva segura o item até ser entregue ou cancelada. O pagamento é feito na retirada; o CRM só registra como foi pago.",
  Visitantes:
    "O formulário do QR code é público: o visitante preenche sem conta, mas só enquanto o código do culto vale (de 3 horas a 3 dias), e não vê dado de ninguém. Menores de 18 anos precisam informar um responsável. Quem já veio é reconhecido pelo WhatsApp e ganha mais uma visita, sem ficha duplicada.",
  Sistema: "Administradores têm todas as permissões, independentemente dos papéis.",
};
