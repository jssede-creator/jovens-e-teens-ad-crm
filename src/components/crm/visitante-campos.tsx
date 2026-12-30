import { Field, TextInput } from "@/components/cadastro/ui";
import { COMO_CONHECEU, FAIXAS_IDADE } from "@/lib/visitantes";
import { cn } from "@/lib/utils";

/**
 * Campos do visitante: os mesmos no formulário do QR code e no registro pela
 * recepção. Só o essencial: nome, WhatsApp, idade e como conheceu. Para
 * menores de 18, o nome e o WhatsApp de um responsável.
 */

export type DadosVisitante = {
  nome: string;
  telefone: string;
  faixa: string;
  como: string;
  respNome: string;
  respTel: string;
  querContato: boolean;
};

export const VISITANTE_VAZIO: DadosVisitante = {
  nome: "",
  telefone: "",
  faixa: "",
  como: "",
  respNome: "",
  respTel: "",
  querContato: true,
};

const digitos = (t: string) => t.replace(/[^0-9]/g, "");

/** Mensagem do primeiro problema do formulário, ou null se está tudo certo. */
export function validarVisitante(d: DadosVisitante, telefoneObrigatorio: boolean): string | null {
  if (d.nome.trim().length < 2) return "Escreva o nome.";
  const tel = digitos(d.telefone);
  if (telefoneObrigatorio && tel.length < 10) return "Informe o WhatsApp com DDD.";
  if (tel.length > 0 && tel.length < 10) return "WhatsApp incompleto: use DDD e número.";
  if (d.faixa === "12-17") {
    if (d.respNome.trim().length < 2)
      return "Para menores de 18, informe o nome de um responsável.";
    if (digitos(d.respTel).length < 10) return "Informe o WhatsApp do responsável, com DDD.";
  }
  return null;
}

function Chip({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cn(
        "min-h-10 rounded-full border px-4 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jt-gold",
        ativo
          ? "border-jt-blue bg-jt-blue text-white"
          : "border-jt-line bg-jt-panel text-jt-text hover:bg-jt-panel-2",
      )}
    >
      {children}
    </button>
  );
}

export function CamposVisitante({
  dados,
  onChange,
  telefoneObrigatorio,
  falandoComVisitante,
}: {
  dados: DadosVisitante;
  onChange: (d: DadosVisitante) => void;
  telefoneObrigatorio: boolean;
  /** No QR code o texto fala com o visitante ("seu"); na recepção, sobre ele. */
  falandoComVisitante: boolean;
}) {
  const muda = (campos: Partial<DadosVisitante>) => onChange({ ...dados, ...campos });
  const voce = falandoComVisitante;

  return (
    <div className="space-y-5">
      <Field label={voce ? "Seu nome" : "Nome"} htmlFor="vis-nome" obrigatorio>
        <TextInput
          id="vis-nome"
          value={dados.nome}
          autoComplete="name"
          maxLength={120}
          onValueChange={(v) => muda({ nome: v })}
          placeholder={voce ? "Como podemos te chamar?" : "Nome do visitante"}
        />
      </Field>

      <Field
        label={voce ? "Seu WhatsApp" : "WhatsApp"}
        htmlFor="vis-tel"
        obrigatorio={telefoneObrigatorio}
        dica={
          voce
            ? "Com DDD. É por ele que te reconhecemos quando você voltar."
            : "Com DDD. Se a pessoa já veio antes, o número faz a visita contar para ela."
        }
      >
        <TextInput
          id="vis-tel"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          mascara="telefone"
          value={dados.telefone}
          onValueChange={(v) => muda({ telefone: v })}
          placeholder="(11) 98765-4321"
        />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-jt-text">{voce ? "Sua idade" : "Idade"}</legend>
        <div className="flex flex-wrap gap-2">
          {FAIXAS_IDADE.map((f) => (
            <Chip
              key={f.valor}
              ativo={dados.faixa === f.valor}
              onClick={() => muda({ faixa: dados.faixa === f.valor ? "" : f.valor })}
            >
              {f.rotulo}
            </Chip>
          ))}
        </div>
      </fieldset>

      {dados.faixa === "12-17" ? (
        <div className="space-y-4 rounded-xl border border-jt-line bg-jt-panel-2/60 p-4">
          <p className="text-sm text-jt-muted">
            {voce
              ? "Como você tem menos de 18 anos, precisamos do contato de um responsável (pai, mãe ou quem cuida de você)."
              : "Menor de 18 anos: informe um responsável (pai, mãe ou quem cuida)."}
          </p>
          <Field label="Nome do responsável" htmlFor="vis-resp" obrigatorio>
            <TextInput
              id="vis-resp"
              value={dados.respNome}
              maxLength={120}
              onValueChange={(v) => muda({ respNome: v })}
            />
          </Field>
          <Field label="WhatsApp do responsável" htmlFor="vis-resp-tel" obrigatorio>
            <TextInput
              id="vis-resp-tel"
              type="tel"
              inputMode="tel"
              mascara="telefone"
              value={dados.respTel}
              onValueChange={(v) => muda({ respTel: v })}
              placeholder="(11) 98765-4321"
            />
          </Field>
        </div>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-jt-text">
          {voce ? "Como você conheceu a gente?" : "Como conheceu"}
        </legend>
        <div className="flex flex-wrap gap-2">
          {COMO_CONHECEU.map((c) => (
            <Chip
              key={c}
              ativo={dados.como === c}
              onClick={() => muda({ como: dados.como === c ? "" : c })}
            >
              {c}
            </Chip>
          ))}
        </div>
      </fieldset>

      <label className="flex items-start gap-3 text-sm text-jt-text">
        <input
          type="checkbox"
          checked={dados.querContato}
          onChange={(e) => muda({ querContato: e.target.checked })}
          className="mt-0.5 h-5 w-5 shrink-0 accent-jt-blue"
        />
        <span>
          {voce
            ? "Quero receber uma mensagem de boas-vindas pelo WhatsApp"
            : "Aceita receber mensagem de boas-vindas pelo WhatsApp"}
        </span>
      </label>
    </div>
  );
}
