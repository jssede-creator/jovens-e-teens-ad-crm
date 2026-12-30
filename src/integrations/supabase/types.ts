export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      atividade_encontros: {
        Row: {
          atividade_id: string
          created_at: string
          data: string
          id: string
          observacao: string | null
        }
        ComputedFields: never
        Insert: {
          atividade_id: string
          created_at?: string
          data: string
          id?: string
          observacao?: string | null
        }
        Update: {
          atividade_id?: string
          created_at?: string
          data?: string
          id?: string
          observacao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "atividade_encontros_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
        ]
      }
      atividade_integrantes: {
        Row: {
          atividade_id: string
          cadastro_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          atividade_id: string
          cadastro_id: string
          created_at?: string
        }
        Update: {
          atividade_id?: string
          cadastro_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atividade_integrantes_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividade_integrantes_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
        ]
      }
      atividade_presencas: {
        Row: {
          atividade_id: string
          cadastro_id: string
          created_at: string
          data: string
          encontro_id: string
          id: string
          papel: string
          presente: boolean
        }
        ComputedFields: never
        Insert: {
          atividade_id: string
          cadastro_id: string
          created_at?: string
          data: string
          encontro_id: string
          id?: string
          papel?: string
          presente: boolean
        }
        Update: {
          atividade_id?: string
          cadastro_id?: string
          created_at?: string
          data?: string
          encontro_id?: string
          id?: string
          papel?: string
          presente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "atividade_presencas_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividade_presencas_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividade_presencas_encontro_id_fkey"
            columns: ["encontro_id"]
            isOneToOne: false
            referencedRelation: "atividade_encontros"
            referencedColumns: ["id"]
          },
        ]
      }
      atividade_responsaveis: {
        Row: {
          atividade_id: string
          cadastro_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          atividade_id: string
          cadastro_id: string
          created_at?: string
        }
        Update: {
          atividade_id?: string
          cadastro_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atividade_responsaveis_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividade_responsaveis_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
        ]
      }
      atividade_tipos: {
        Row: {
          ativo: boolean
          created_at: string
          faltas_para_alerta: number
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          faltas_para_alerta?: number
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          faltas_para_alerta?: number
          id?: string
          nome?: string
        }
        Relationships: []
      }
      atividades: {
        Row: {
          ativa: boolean
          congregacao_id: string
          created_at: string
          descricao: string | null
          dia_semana: number
          faltas_para_alerta: number | null
          hora_fim: string
          hora_inicio: string
          id: string
          local: string | null
          nome: string
          tipo_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativa?: boolean
          congregacao_id: string
          created_at?: string
          descricao?: string | null
          dia_semana: number
          faltas_para_alerta?: number | null
          hora_fim: string
          hora_inicio: string
          id?: string
          local?: string | null
          nome: string
          tipo_id: string
          updated_at?: string
        }
        Update: {
          ativa?: boolean
          congregacao_id?: string
          created_at?: string
          descricao?: string | null
          dia_semana?: number
          faltas_para_alerta?: number | null
          hora_fim?: string
          hora_inicio?: string
          id?: string
          local?: string | null
          nome?: string
          tipo_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atividades_congregacao_id_fkey"
            columns: ["congregacao_id"]
            isOneToOne: false
            referencedRelation: "congregacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividades_tipo_id_fkey"
            columns: ["tipo_id"]
            isOneToOne: false
            referencedRelation: "atividade_tipos"
            referencedColumns: ["id"]
          },
        ]
      }
      alerta_leituras: {
        Row: {
          alerta_id: string
          lido_em: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alerta_id: string
          lido_em?: string
          user_id?: string
        }
        Update: {
          alerta_id?: string
          lido_em?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerta_leituras_alerta_id_fkey"
            columns: ["alerta_id"]
            isOneToOne: false
            referencedRelation: "alertas_ausencia"
            referencedColumns: ["id"]
          },
        ]
      }
      alertas_ausencia: {
        Row: {
          cadastro_id: string
          cadastro_nome: string
          created_at: string
          desde: string | null
          faltas: number
          id: string
          limite: number
          origem: string
          papel: string
          referencia_id: string
          referencia_nome: string
          resolvido_em: string | null
          resolvido_motivo: string | null
          resolvido_por: string | null
          resolvido_por_nome: string | null
          status: string
          ultima_falta: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          cadastro_nome?: string
          created_at?: string
          desde?: string | null
          faltas: number
          id?: string
          limite: number
          origem: string
          papel?: string
          referencia_id: string
          referencia_nome?: string
          resolvido_em?: string | null
          resolvido_motivo?: string | null
          resolvido_por?: string | null
          resolvido_por_nome?: string | null
          status?: string
          ultima_falta?: string | null
          updated_at?: string
        }
        Update: {
          cadastro_id?: string
          cadastro_nome?: string
          created_at?: string
          desde?: string | null
          faltas?: number
          id?: string
          limite?: number
          origem?: string
          papel?: string
          referencia_id?: string
          referencia_nome?: string
          resolvido_em?: string | null
          resolvido_motivo?: string | null
          resolvido_por?: string | null
          resolvido_por_nome?: string | null
          status?: string
          ultima_falta?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "alertas_ausencia_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
        ]
      }
      arquivos: {
        Row: {
          caminho: string
          created_at: string
          enviado_por: string | null
          enviado_por_nome: string | null
          id: string
          nome: string
          pasta_id: string | null
          tamanho: number
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          caminho: string
          created_at?: string
          enviado_por?: string | null
          enviado_por_nome?: string | null
          id?: string
          nome: string
          pasta_id?: string | null
          tamanho?: number
          tipo?: string | null
        }
        Update: {
          caminho?: string
          created_at?: string
          enviado_por?: string | null
          enviado_por_nome?: string | null
          id?: string
          nome?: string
          pasta_id?: string | null
          tamanho?: number
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "arquivos_pasta_id_fkey"
            columns: ["pasta_id"]
            isOneToOne: false
            referencedRelation: "arquivos_pastas"
            referencedColumns: ["id"]
          },
        ]
      }
      arquivos_pastas: {
        Row: {
          created_at: string
          criado_por: string | null
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string | null
          id?: string
          nome: string
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          id?: string
          nome?: string
        }
        Relationships: []
      }
      auditoria: {
        Row: {
          acao: string
          created_at: string
          detalhe: string | null
          entidade: string
          entidade_id: string | null
          id: string
          user_id: string | null
          user_nome: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          detalhe?: string | null
          entidade: string
          entidade_id?: string | null
          id?: string
          user_id?: string | null
          user_nome?: string
        }
        Update: {
          acao?: string
          created_at?: string
          detalhe?: string | null
          entidade?: string
          entidade_id?: string | null
          id?: string
          user_id?: string | null
          user_nome?: string
        }
        Relationships: []
      }
      cadastros: {
        Row: {
          bairro: string | null
          cep: string
          cidade: string
          compartilhou_dados_complementares: boolean
          complementares_respondido: boolean
          complemento: string | null
          congregacao_id: string | null
          cpf: string
          curso: string | null
          data_cadastro: string
          data_nascimento: string
          email: string
          endereco: string
          escolaridade: string | null
          estado_civil: string | null
          id: string
          lgpd_aceito: boolean
          local_estudo: string | null
          mora_com_pais: boolean | null
          nome_completo: string
          numero: string | null
          ponto_referencia: string | null
          renda_familiar: string | null
          renda_mensal: string | null
          rg: string
          telefone: string
          trabalha_atualmente: boolean | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          bairro?: string | null
          cep: string
          cidade: string
          compartilhou_dados_complementares?: boolean
          complementares_respondido?: boolean
          complemento?: string | null
          congregacao_id?: string | null
          cpf: string
          curso?: string | null
          data_cadastro?: string
          data_nascimento: string
          email: string
          endereco: string
          escolaridade?: string | null
          estado_civil?: string | null
          id?: string
          lgpd_aceito: boolean
          local_estudo?: string | null
          mora_com_pais?: boolean | null
          nome_completo: string
          numero?: string | null
          ponto_referencia?: string | null
          renda_familiar?: string | null
          renda_mensal?: string | null
          rg: string
          telefone: string
          trabalha_atualmente?: boolean | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          bairro?: string | null
          cep?: string
          cidade?: string
          compartilhou_dados_complementares?: boolean
          complementares_respondido?: boolean
          complemento?: string | null
          congregacao_id?: string | null
          cpf?: string
          curso?: string | null
          data_cadastro?: string
          data_nascimento?: string
          email?: string
          endereco?: string
          escolaridade?: string | null
          estado_civil?: string | null
          id?: string
          lgpd_aceito?: boolean
          local_estudo?: string | null
          mora_com_pais?: boolean | null
          nome_completo?: string
          numero?: string | null
          ponto_referencia?: string | null
          renda_familiar?: string | null
          renda_mensal?: string | null
          rg?: string
          telefone?: string
          trabalha_atualmente?: boolean | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cadastros_congregacao_id_fkey"
            columns: ["congregacao_id"]
            isOneToOne: false
            referencedRelation: "congregacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      composicao_familiar: {
        Row: {
          cadastro_id: string
          created_at: string
          id: string
          idade: number | null
          nome_completo: string
          ocupacao: string | null
          parentesco: string | null
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          created_at?: string
          id?: string
          idade?: number | null
          nome_completo: string
          ocupacao?: string | null
          parentesco?: string | null
        }
        Update: {
          cadastro_id?: string
          created_at?: string
          id?: string
          idade?: number | null
          nome_completo?: string
          ocupacao?: string | null
          parentesco?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "composicao_familiar_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
        ]
      }
      congregacoes: {
        Row: {
          bairro: string
          cep: string
          cidade: string
          created_at: string
          endereco: string
          estado: string
          id: string
          nome: string
          numero: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bairro: string
          cep: string
          cidade: string
          created_at?: string
          endereco: string
          estado: string
          id?: string
          nome: string
          numero?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          bairro?: string
          cep?: string
          cidade?: string
          created_at?: string
          endereco?: string
          estado?: string
          id?: string
          nome?: string
          numero?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      cuidado_contatos: {
        Row: {
          cadastro_id: string
          canal: string
          contatado_por: string | null
          contatado_por_nome: string | null
          created_at: string
          id: string
          motivo: string
          observacao: string | null
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          canal: string
          contatado_por?: string | null
          contatado_por_nome?: string | null
          created_at?: string
          id?: string
          motivo: string
          observacao?: string | null
        }
        Update: {
          cadastro_id?: string
          canal?: string
          contatado_por?: string | null
          contatado_por_nome?: string | null
          created_at?: string
          id?: string
          motivo?: string
          observacao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cuidado_contatos_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
        ]
      }
      ebd_aulas: {
        Row: {
          created_at: string
          data: string
          hora_fim: string
          hora_inicio: string
          id: string
          nome: string
          turma_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: string
          hora_fim: string
          hora_inicio: string
          id?: string
          nome: string
          turma_id: string
        }
        Update: {
          created_at?: string
          data?: string
          hora_fim?: string
          hora_inicio?: string
          id?: string
          nome?: string
          turma_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebd_aulas_turma_id_fkey"
            columns: ["turma_id"]
            isOneToOne: false
            referencedRelation: "ebd_turmas"
            referencedColumns: ["id"]
          },
        ]
      }
      ebd_frequencia: {
        Row: {
          cadastro_id: string
          created_at: string
          data: string
          id: string
          papel: string
          presente: boolean
          turma_id: string
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          created_at?: string
          data: string
          id?: string
          papel?: string
          presente: boolean
          turma_id: string
        }
        Update: {
          cadastro_id?: string
          created_at?: string
          data?: string
          id?: string
          papel?: string
          presente?: boolean
          turma_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebd_frequencia_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebd_frequencia_turma_id_fkey"
            columns: ["turma_id"]
            isOneToOne: false
            referencedRelation: "ebd_turmas"
            referencedColumns: ["id"]
          },
        ]
      }
      ebd_matriculas: {
        Row: {
          cadastro_id: string
          created_at: string
          id: string
          turma_id: string
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          created_at?: string
          id?: string
          turma_id: string
        }
        Update: {
          cadastro_id?: string
          created_at?: string
          id?: string
          turma_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebd_matriculas_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebd_matriculas_turma_id_fkey"
            columns: ["turma_id"]
            isOneToOne: false
            referencedRelation: "ebd_turmas"
            referencedColumns: ["id"]
          },
        ]
      }
      ebd_turma_professores: {
        Row: {
          cadastro_id: string
          created_at: string
          turma_id: string
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          created_at?: string
          turma_id: string
        }
        Update: {
          cadastro_id?: string
          created_at?: string
          turma_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebd_turma_professores_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebd_turma_professores_turma_id_fkey"
            columns: ["turma_id"]
            isOneToOne: false
            referencedRelation: "ebd_turmas"
            referencedColumns: ["id"]
          },
        ]
      }
      ebd_turmas: {
        Row: {
          congregacao_id: string
          created_at: string
          faltas_para_alerta: number
          id: string
          idade_max: number
          idade_min: number
          nome: string
        }
        ComputedFields: never
        Insert: {
          congregacao_id: string
          created_at?: string
          faltas_para_alerta?: number
          id?: string
          idade_max: number
          idade_min: number
          nome: string
        }
        Update: {
          congregacao_id?: string
          created_at?: string
          faltas_para_alerta?: number
          id?: string
          idade_max?: number
          idade_min?: number
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebd_turmas_congregacao_id_fkey"
            columns: ["congregacao_id"]
            isOneToOne: false
            referencedRelation: "congregacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      escala_funcoes: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      escala_membros: {
        Row: {
          cadastro_id: string
          created_at: string
          detalhe: string | null
          escala_id: string
          funcao_id: string
          id: string
          motivo: string | null
          respondido_em: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          created_at?: string
          detalhe?: string | null
          escala_id: string
          funcao_id: string
          id?: string
          motivo?: string | null
          respondido_em?: string | null
          status?: string
        }
        Update: {
          cadastro_id?: string
          created_at?: string
          detalhe?: string | null
          escala_id?: string
          funcao_id?: string
          id?: string
          motivo?: string | null
          respondido_em?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "escala_membros_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escala_membros_escala_id_fkey"
            columns: ["escala_id"]
            isOneToOne: false
            referencedRelation: "escalas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escala_membros_funcao_id_fkey"
            columns: ["funcao_id"]
            isOneToOne: false
            referencedRelation: "escala_funcoes"
            referencedColumns: ["id"]
          },
        ]
      }
      escalas: {
        Row: {
          atividade_id: string
          created_at: string
          data: string
          id: string
          observacao: string | null
        }
        ComputedFields: never
        Insert: {
          atividade_id: string
          created_at?: string
          data: string
          id?: string
          observacao?: string | null
        }
        Update: {
          atividade_id?: string
          created_at?: string
          data?: string
          id?: string
          observacao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "escalas_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
        ]
      }
      oracao_pedidos: {
        Row: {
          anonimo: boolean
          autor_nome: string
          cadastro_id: string | null
          categoria: string
          created_at: string
          encerrado_em: string | null
          id: string
          status: string
          testemunho: string | null
          texto: string
          updated_at: string
          user_id: string
          visibilidade: string
        }
        ComputedFields: never
        Insert: {
          anonimo?: boolean
          autor_nome: string
          cadastro_id?: string | null
          categoria?: string
          created_at?: string
          encerrado_em?: string | null
          id?: string
          status?: string
          testemunho?: string | null
          texto: string
          updated_at?: string
          user_id?: string
          visibilidade: string
        }
        Update: {
          anonimo?: boolean
          autor_nome?: string
          cadastro_id?: string | null
          categoria?: string
          created_at?: string
          encerrado_em?: string | null
          id?: string
          status?: string
          testemunho?: string | null
          texto?: string
          updated_at?: string
          user_id?: string
          visibilidade?: string
        }
        Relationships: []
      }
      evento_inscricoes: {
        Row: {
          cadastro_id: string | null
          codigo: string | null
          confirmado_em: string | null
          confirmado_por: string | null
          confirmado_por_nome: string | null
          created_at: string
          email: string
          evento_id: string
          excecao_motivo: string | null
          id: string
          nome: string
          observacao: string | null
          origem: string
          pagamento: string
          presenca: string | null
          presenca_em: string | null
          presenca_por: string | null
          presenca_por_nome: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cadastro_id?: string | null
          codigo?: string | null
          confirmado_em?: string | null
          confirmado_por?: string | null
          confirmado_por_nome?: string | null
          created_at?: string
          email: string
          evento_id: string
          excecao_motivo?: string | null
          id?: string
          nome: string
          observacao?: string | null
          origem?: string
          pagamento?: string
          presenca?: string | null
          presenca_em?: string | null
          presenca_por?: string | null
          presenca_por_nome?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          cadastro_id?: string | null
          codigo?: string | null
          confirmado_em?: string | null
          confirmado_por?: string | null
          confirmado_por_nome?: string | null
          created_at?: string
          email?: string
          evento_id?: string
          excecao_motivo?: string | null
          id?: string
          nome?: string
          observacao?: string | null
          origem?: string
          pagamento?: string
          presenca?: string | null
          presenca_em?: string | null
          presenca_por?: string | null
          presenca_por_nome?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "evento_inscricoes_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evento_inscricoes_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos: {
        Row: {
          aprovador_id: string | null
          aprovador_nome: string | null
          categoria: string
          checkin_responsavel_id: string | null
          checkin_responsavel_nome: string | null
          congregacao_id: string | null
          created_at: string
          criado_por: string | null
          data: string
          descricao: string | null
          hora_fim: string
          hora_inicio: string
          id: string
          local: string
          status: string
          taxa: number | null
          titulo: string
          updated_at: string
          vagas: number | null
        }
        ComputedFields: never
        Insert: {
          aprovador_id?: string | null
          aprovador_nome?: string | null
          categoria?: string
          checkin_responsavel_id?: string | null
          checkin_responsavel_nome?: string | null
          congregacao_id?: string | null
          created_at?: string
          criado_por?: string | null
          data: string
          descricao?: string | null
          hora_fim: string
          hora_inicio: string
          id?: string
          local: string
          status?: string
          taxa?: number | null
          titulo: string
          updated_at?: string
          vagas?: number | null
        }
        Update: {
          aprovador_id?: string | null
          aprovador_nome?: string | null
          categoria?: string
          checkin_responsavel_id?: string | null
          checkin_responsavel_nome?: string | null
          congregacao_id?: string | null
          created_at?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          hora_fim?: string
          hora_inicio?: string
          id?: string
          local?: string
          status?: string
          taxa?: number | null
          titulo?: string
          updated_at?: string
          vagas?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "eventos_congregacao_id_fkey"
            columns: ["congregacao_id"]
            isOneToOne: false
            referencedRelation: "congregacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      membro_anotacoes: {
        Row: {
          autor_id: string | null
          autor_nome: string
          cadastro_id: string
          corpo: string
          created_at: string
          id: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          autor_nome?: string
          cadastro_id: string
          corpo?: string
          created_at?: string
          id?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          autor_id?: string | null
          autor_nome?: string
          cadastro_id?: string
          corpo?: string
          created_at?: string
          id?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "membro_anotacoes_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
        ]
      }
      membro_documentos: {
        Row: {
          cadastro_id: string
          caminho: string
          created_at: string
          enviado_por: string | null
          enviado_por_nome: string
          id: string
          nome: string
          tamanho: number
          tipo_mime: string | null
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          caminho: string
          created_at?: string
          enviado_por?: string | null
          enviado_por_nome?: string
          id?: string
          nome: string
          tamanho?: number
          tipo_mime?: string | null
        }
        Update: {
          cadastro_id?: string
          caminho?: string
          created_at?: string
          enviado_por?: string | null
          enviado_por_nome?: string
          id?: string
          nome?: string
          tamanho?: number
          tipo_mime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "membro_documentos_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: false
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
        ]
      }
      membro_ministerio: {
        Row: {
          cadastro_id: string
          cargo: string | null
          data_batismo_aguas: string | null
          data_batismo_espirito: string | null
          data_consagracao: string | null
          sexo: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cadastro_id: string
          cargo?: string | null
          data_batismo_aguas?: string | null
          data_batismo_espirito?: string | null
          data_consagracao?: string | null
          sexo?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cadastro_id?: string
          cargo?: string | null
          data_batismo_aguas?: string | null
          data_batismo_espirito?: string | null
          data_consagracao?: string | null
          sexo?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "membro_ministerio_cadastro_id_fkey"
            columns: ["cadastro_id"]
            isOneToOne: true
            referencedRelation: "cadastros"
            referencedColumns: ["id"]
          },
        ]
      }
      module_access: {
        Row: {
          granted_at: string
          granted_by: string | null
          module_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          module_key: string
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          module_key?: string
          user_id?: string
        }
        Relationships: []
      }
      papeis: {
        Row: {
          created_at: string
          descricao: string | null
          id: string
          nome: string
          sistema: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          sistema?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          sistema?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      papel_permissoes: {
        Row: {
          module_key: string
          papel_id: string
        }
        ComputedFields: never
        Insert: {
          module_key: string
          papel_id: string
        }
        Update: {
          module_key?: string
          papel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "papel_permissoes_papel_id_fkey"
            columns: ["papel_id"]
            isOneToOne: false
            referencedRelation: "papeis"
            referencedColumns: ["id"]
          },
        ]
      }
      papo_reto_agendamentos: {
        Row: {
          assunto: string
          created_at: string
          data: string
          hora_fim: string
          hora_inicio: string
          horario_id: string | null
          id: string
          local: string | null
          mensagem: string | null
          resposta: string | null
          solicitante_email: string
          solicitante_nome: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assunto: string
          created_at?: string
          data: string
          hora_fim: string
          hora_inicio: string
          horario_id?: string | null
          id?: string
          local?: string | null
          mensagem?: string | null
          resposta?: string | null
          solicitante_email: string
          solicitante_nome: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assunto?: string
          created_at?: string
          data?: string
          hora_fim?: string
          hora_inicio?: string
          horario_id?: string | null
          id?: string
          local?: string | null
          mensagem?: string | null
          resposta?: string | null
          solicitante_email?: string
          solicitante_nome?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "papo_reto_agendamentos_horario_id_fkey"
            columns: ["horario_id"]
            isOneToOne: false
            referencedRelation: "papo_reto_horarios"
            referencedColumns: ["id"]
          },
        ]
      }
      papo_reto_anotacoes: {
        Row: {
          agendamento_id: string
          autor_id: string | null
          autor_nome: string
          corpo: string
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agendamento_id: string
          autor_id?: string | null
          autor_nome?: string
          corpo: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          agendamento_id?: string
          autor_id?: string | null
          autor_nome?: string
          corpo?: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "papo_reto_anotacoes_agendamento_id_fkey"
            columns: ["agendamento_id"]
            isOneToOne: false
            referencedRelation: "papo_reto_agendamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      papo_reto_horarios: {
        Row: {
          created_at: string
          criado_por: string | null
          data: string
          hora_fim: string
          hora_inicio: string
          id: string
          local: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string | null
          data: string
          hora_fim: string
          hora_inicio: string
          id?: string
          local?: string | null
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          data?: string
          hora_fim?: string
          hora_inicio?: string
          id?: string
          local?: string | null
        }
        Relationships: []
      }
      projeto_tarefas: {
        Row: {
          created_at: string
          descricao: string | null
          fase: string
          fim: string | null
          id: string
          inicio: string | null
          numero: number
          ordem: number
          prioridade: string
          projeto_id: string
          responsavel_id: string | null
          responsavel_nome: string | null
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          fase: string
          fim?: string | null
          id?: string
          inicio?: string | null
          numero?: number
          ordem?: number
          prioridade?: string
          projeto_id: string
          responsavel_id?: string | null
          responsavel_nome?: string | null
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          fase?: string
          fim?: string | null
          id?: string
          inicio?: string | null
          numero?: number
          ordem?: number
          prioridade?: string
          projeto_id?: string
          responsavel_id?: string | null
          responsavel_nome?: string | null
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_tarefas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      projetos: {
        Row: {
          arquivado_em: string | null
          concluido_em: string | null
          created_at: string
          criado_por: string | null
          descricao: string | null
          id: string
          ordem: number
          prazo: string | null
          responsavel: string | null
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arquivado_em?: string | null
          concluido_em?: string | null
          created_at?: string
          criado_por?: string | null
          descricao?: string | null
          id?: string
          ordem?: number
          prazo?: string | null
          responsavel?: string | null
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          arquivado_em?: string | null
          concluido_em?: string | null
          created_at?: string
          criado_por?: string | null
          descricao?: string | null
          id?: string
          ordem?: number
          prazo?: string | null
          responsavel?: string | null
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      usuario_papeis: {
        Row: {
          atribuido_em: string
          atribuido_por: string | null
          papel_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atribuido_em?: string
          atribuido_por?: string | null
          papel_id: string
          user_id: string
        }
        Update: {
          atribuido_em?: string
          atribuido_por?: string | null
          papel_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuario_papeis_papel_id_fkey"
            columns: ["papel_id"]
            isOneToOne: false
            referencedRelation: "papeis"
            referencedColumns: ["id"]
          },
        ]
      }
      loja_produtos: {
        Row: {
          ativo: boolean
          categoria: string
          created_at: string
          descricao: string | null
          foto_caminho: string | null
          id: string
          nome: string
          preco: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          descricao?: string | null
          foto_caminho?: string | null
          id?: string
          nome: string
          preco: number
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          descricao?: string | null
          foto_caminho?: string | null
          id?: string
          nome?: string
          preco?: number
          updated_at?: string
        }
        Relationships: []
      }
      loja_variacoes: {
        Row: {
          estoque: number
          estoque_minimo: number
          id: string
          nome: string
          ordem: number
          produto_id: string
        }
        ComputedFields: never
        Insert: {
          estoque?: number
          estoque_minimo?: number
          id?: string
          nome: string
          ordem?: number
          produto_id: string
        }
        Update: {
          estoque?: number
          estoque_minimo?: number
          id?: string
          nome?: string
          ordem?: number
          produto_id?: string
        }
        Relationships: []
      }
      loja_venda_itens: {
        Row: {
          id: string
          preco_unit: number
          produto_id: string | null
          produto_nome: string
          quantidade: number
          variacao_id: string | null
          variacao_nome: string
          venda_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          preco_unit: number
          produto_id?: string | null
          produto_nome: string
          quantidade: number
          variacao_id?: string | null
          variacao_nome: string
          venda_id: string
        }
        Update: {
          id?: string
          preco_unit?: number
          produto_id?: string | null
          produto_nome?: string
          quantidade?: number
          variacao_id?: string | null
          variacao_nome?: string
          venda_id?: string
        }
        Relationships: []
      }
      loja_vendas: {
        Row: {
          cancelada: boolean
          cancelada_em: string | null
          comprador_nome: string | null
          created_at: string
          forma_pagamento: string
          id: string
          origem: string
          reserva_id: string | null
          total: number
          vendido_por: string | null
          vendido_por_nome: string | null
        }
        ComputedFields: never
        Insert: {
          cancelada?: boolean
          cancelada_em?: string | null
          comprador_nome?: string | null
          created_at?: string
          forma_pagamento: string
          id?: string
          origem?: string
          reserva_id?: string | null
          total?: number
          vendido_por?: string | null
          vendido_por_nome?: string | null
        }
        Update: {
          cancelada?: boolean
          cancelada_em?: string | null
          comprador_nome?: string | null
          created_at?: string
          forma_pagamento?: string
          id?: string
          origem?: string
          reserva_id?: string | null
          total?: number
          vendido_por?: string | null
          vendido_por_nome?: string | null
        }
        Relationships: []
      }
      visita_codigos: {
        Row: {
          ativo: boolean
          codigo: string
          congregacao_id: string | null
          created_at: string
          criado_por: string | null
          rotulo: string
          usos: number
          valido_ate: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          codigo: string
          congregacao_id?: string | null
          created_at?: string
          criado_por?: string | null
          rotulo: string
          usos?: number
          valido_ate: string
        }
        Update: {
          ativo?: boolean
          codigo?: string
          congregacao_id?: string | null
          created_at?: string
          criado_por?: string | null
          rotulo?: string
          usos?: number
          valido_ate?: string
        }
        Relationships: []
      }
      visitante_contatos: {
        Row: {
          autor_id: string | null
          autor_nome: string | null
          canal: string
          created_at: string
          id: string
          observacao: string | null
          visitante_id: string
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          autor_nome?: string | null
          canal: string
          created_at?: string
          id?: string
          observacao?: string | null
          visitante_id: string
        }
        Update: {
          autor_id?: string | null
          autor_nome?: string | null
          canal?: string
          created_at?: string
          id?: string
          observacao?: string | null
          visitante_id?: string
        }
        Relationships: []
      }
      visitante_visitas: {
        Row: {
          created_at: string
          data: string
          id: string
          origem: string
          visitante_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: string
          id?: string
          origem?: string
          visitante_id: string
        }
        Update: {
          created_at?: string
          data?: string
          id?: string
          origem?: string
          visitante_id?: string
        }
        Relationships: []
      }
      visitantes: {
        Row: {
          cadastro_id: string | null
          como_conheceu: string | null
          congregacao_id: string | null
          created_at: string
          etapa: string
          faixa_idade: string | null
          id: string
          lgpd_aceito: boolean
          nome: string
          observacao: string | null
          origem: string
          padrinho_cadastro_id: string | null
          primeira_visita: string
          quer_contato: boolean
          registrado_por: string | null
          responsavel_legal_nome: string | null
          responsavel_legal_telefone: string | null
          telefone: string
          ultima_visita: string
          ultimo_contato_em: string | null
          updated_at: string
          visitas: number
        }
        ComputedFields: never
        Insert: {
          cadastro_id?: string | null
          como_conheceu?: string | null
          congregacao_id?: string | null
          created_at?: string
          etapa?: string
          faixa_idade?: string | null
          id?: string
          lgpd_aceito?: boolean
          nome: string
          observacao?: string | null
          origem?: string
          padrinho_cadastro_id?: string | null
          primeira_visita?: string
          quer_contato?: boolean
          registrado_por?: string | null
          responsavel_legal_nome?: string | null
          responsavel_legal_telefone?: string | null
          telefone?: string
          ultima_visita?: string
          ultimo_contato_em?: string | null
          updated_at?: string
          visitas?: number
        }
        Update: {
          cadastro_id?: string | null
          como_conheceu?: string | null
          congregacao_id?: string | null
          created_at?: string
          etapa?: string
          faixa_idade?: string | null
          id?: string
          lgpd_aceito?: boolean
          nome?: string
          observacao?: string | null
          origem?: string
          padrinho_cadastro_id?: string | null
          primeira_visita?: string
          quer_contato?: boolean
          registrado_por?: string | null
          responsavel_legal_nome?: string | null
          responsavel_legal_telefone?: string | null
          telefone?: string
          ultima_visita?: string
          ultimo_contato_em?: string | null
          updated_at?: string
          visitas?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      alerta_resolver: {
        Args: { _alerta_id: string; _motivo: string };
        Returns: undefined;
      };
      oracao_atualizar: {
        Args: { _id: string; _status: string; _testemunho: string };
        Returns: undefined;
      };
      oracao_listar: {
        Args: { _dias?: number };
        Returns: {
          anonimo: boolean;
          autor_nome: string | null;
          categoria: string;
          created_at: string;
          encerrado_em: string | null;
          eu_orando: boolean;
          id: string;
          orando: number;
          status: string;
          testemunho: string | null;
          texto: string;
          visibilidade: string;
        }[];
      };
      oracao_meus_pedidos: {
        Args: Record<PropertyKey, never>;
        Returns: {
          anonimo: boolean;
          categoria: string;
          created_at: string;
          encerrado_em: string | null;
          id: string;
          orando: number;
          status: string;
          testemunho: string | null;
          texto: string;
          visibilidade: string;
        }[];
      };
      oracao_orar: {
        Args: { _orando: boolean; _pedido_id: string };
        Returns: undefined;
      };
      oracao_pedir: {
        Args: { _anonimo: boolean; _categoria: string; _texto: string; _visibilidade: string };
        Returns: string;
      };
      loja_cancelar_venda: {
        Args: { _id: string };
        Returns: undefined;
      };
      loja_catalogo: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      loja_registrar_venda: {
        Args: { _comprador: string; _forma: string; _itens: Json; _reserva_id: string | null };
        Returns: string;
      };
      loja_reserva_status: {
        Args: { _id: string; _status: string };
        Returns: undefined;
      };
      loja_reservar: {
        Args: { _itens: Json; _observacao: string };
        Returns: string;
      };
      loja_reservas_listar: {
        Args: { _todas: boolean };
        Returns: Json;
      };
      visita_formulario: {
        Args: { _codigo: string };
        Returns: { congregacao: string | null; rotulo: string; valido: boolean }[];
      };
      visita_gerar_codigo: {
        Args: { _congregacao_id: string | null; _horas: number; _rotulo: string };
        Returns: string;
      };
      visita_registrar: {
        Args: {
          _codigo: string;
          _como: string;
          _faixa: string;
          _lgpd: boolean;
          _nome: string;
          _quer_contato: boolean;
          _resp_nome: string;
          _resp_tel: string;
          _site: string;
          _telefone: string;
        };
        Returns: string;
      };
      visitante_registrar: {
        Args: {
          _como: string;
          _congregacao_id: string | null;
          _data: string;
          _faixa: string;
          _nome: string;
          _quer_contato: boolean;
          _resp_nome: string;
          _resp_tel: string;
          _telefone: string;
        };
        Returns: string;
      };
      visitante_registrar_contato: {
        Args: { _canal: string; _id: string; _observacao: string };
        Returns: undefined;
      };
      visitante_buscar_cadastros: {
        Args: { _busca: string };
        Returns: { congregacao: string | null; id: string; nome: string; telefone: string }[];
      };
      visitantes_listar: {
        Args: Record<PropertyKey, never>;
        Returns: {
          cadastro_id: string | null;
          cadastro_nome: string | null;
          como_conheceu: string | null;
          congregacao: string | null;
          congregacao_id: string | null;
          created_at: string;
          etapa: string;
          faixa_idade: string | null;
          id: string;
          nome: string;
          observacao: string | null;
          origem: string;
          padrinho_cadastro_id: string | null;
          padrinho_nome: string | null;
          primeira_visita: string;
          quer_contato: boolean;
          responsavel_legal_nome: string | null;
          responsavel_legal_telefone: string | null;
          telefone: string;
          ultima_visita: string;
          ultimo_contato_em: string | null;
          visitas: number;
        }[];
      };
      escala_responder: {
        Args: { _id: string; _motivo: string; _status: string };
        Returns: undefined;
      };
      escalas_recusas: {
        Args: Record<PropertyKey, never>;
        Returns: {
          atividade: string;
          atividade_id: string;
          data: string;
          escala_id: string;
          funcao: string;
          id: string;
          motivo: string | null;
          nome: string;
          respondido_em: string | null;
        }[];
      };
      minhas_escalas: {
        Args: { _desde?: string };
        Returns: {
          atividade: string;
          atividade_id: string;
          congregacao: string;
          data: string;
          detalhe: string | null;
          equipe: Json;
          escala_id: string;
          funcao: string;
          hora_fim: string;
          hora_inicio: string;
          id: string;
          local: string | null;
          motivo: string | null;
          observacao: string | null;
          status: string;
        }[];
      };
      aniversariantes_proximos: {
        Args: { _dias?: number };
        Returns: {
          cadastro_id: string;
          congregacao: string;
          dias: number;
          idade: number;
          nascimento: string;
          nome: string;
          proximo: string;
          telefone: string | null;
          vinculo: string | null;
        }[];
      };
      atividade_buscar_membros: {
        Args: { _atividade_id: string; _termo: string };
        Returns: { congregacao: string; id: string; nome: string }[];
      };
      atividade_salvar_chamada: {
        Args: { _atividade_id: string; _data: string; _observacao: string; _presencas: Json };
        Returns: string;
      };
      analytics_membros: {
        Args: Record<PropertyKey, never>;
        Returns: {
          batizado_aguas: boolean;
          batizado_espirito: boolean;
          cargo: string | null;
          congregacao: string;
          data_cadastro: string;
          data_nascimento: string;
          id: string;
          nome: string;
          telefone: string | null;
        }[];
      };
      analytics_participacoes: {
        Args: { _ate: string; _desde: string };
        Returns: {
          cadastro_id: string;
          categoria: string | null;
          data: string;
          fonte: string;
          pago: boolean | null;
          presente: boolean;
          referencia: string;
        }[];
      };
      cuidado_listar_contatos: {
        Args: { _desde: string };
        Returns: {
          cadastro_id: string;
          canal: string;
          contatado_por_nome: string | null;
          created_at: string;
          id: string;
          motivo: string;
          observacao: string | null;
        }[];
      };
      cuidado_registrar_contato: {
        Args: { _cadastro_id: string; _canal: string; _motivo: string; _observacao: string };
        Returns: {
          cadastro_id: string;
          canal: string;
          contatado_por: string | null;
          contatado_por_nome: string | null;
          created_at: string;
          id: string;
          motivo: string;
          observacao: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "cuidado_contatos";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      arquivar_projetos_concluidos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      evento_buscar_membros: {
        Args: { _evento_id: string; _termo: string }
        Returns: {
          email: string
          id: string
          nome: string
          user_id: string
        }[]
      }
      evento_checkin_codigo: {
        Args: { _codigo: string; _evento_id: string }
        Returns: {
          cadastro_id: string | null
          codigo: string | null
          confirmado_em: string | null
          confirmado_por: string | null
          confirmado_por_nome: string | null
          created_at: string
          email: string
          evento_id: string
          excecao_motivo: string | null
          id: string
          nome: string
          observacao: string | null
          origem: string
          pagamento: string
          presenca: string | null
          presenca_em: string | null
          presenca_por: string | null
          presenca_por_nome: string | null
          status: string
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "evento_inscricoes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      evento_codigo_comprovante: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      evento_gratuito: { Args: { _evento_id: string }; Returns: boolean }
      evento_marcar_presenca: {
        Args: { _inscricao_id: string; _presenca: string }
        Returns: {
          cadastro_id: string | null
          codigo: string | null
          confirmado_em: string | null
          confirmado_por: string | null
          confirmado_por_nome: string | null
          created_at: string
          email: string
          evento_id: string
          excecao_motivo: string | null
          id: string
          nome: string
          observacao: string | null
          origem: string
          pagamento: string
          presenca: string | null
          presenca_em: string | null
          presenca_por: string | null
          presenca_por_nome: string | null
          status: string
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "evento_inscricoes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      evento_registrar_na_hora: {
        Args: {
          _cadastro_id: string
          _email: string
          _evento_id: string
          _motivo: string
          _nome: string
        }
        Returns: {
          cadastro_id: string | null
          codigo: string | null
          confirmado_em: string | null
          confirmado_por: string | null
          confirmado_por_nome: string | null
          created_at: string
          email: string
          evento_id: string
          excecao_motivo: string | null
          id: string
          nome: string
          observacao: string | null
          origem: string
          pagamento: string
          presenca: string | null
          presenca_em: string | null
          presenca_por: string | null
          presenca_por_nome: string | null
          status: string
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "evento_inscricoes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      eventos_inscritos: {
        Args: Record<PropertyKey, never>
        Returns: {
          evento_id: string
          inscritos: number
        }[]
      }
      has_module_access: {
        Args: { _module: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      nome_da_conta: { Args: Record<PropertyKey, never>; Returns: string }
      pode_aprovar_inscricao: { Args: { _evento_id: string }; Returns: boolean }
      pode_fazer_checkin: { Args: { _evento_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
