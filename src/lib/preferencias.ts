import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

/**
 * Preferências de visualização das listas (colunas, filtros, agrupamento,
 * ordenação, tamanho da página) guardadas no navegador. Assim a lista volta
 * do jeito que a pessoa deixou quando ela sai da página e retorna.
 */

const PREFIXO = "jt:lista:";

// No servidor não há localStorage; no navegador lê antes da pintura para não piscar.
const useEfeitoAntesDaPintura = typeof window === "undefined" ? useEffect : useLayoutEffect;

function ler(chave: string): unknown {
  try {
    const bruto = window.localStorage.getItem(PREFIXO + chave);
    return bruto == null ? undefined : (JSON.parse(bruto) as unknown);
  } catch {
    return undefined;
  }
}

function gravar(chave: string, valor: unknown) {
  try {
    window.localStorage.setItem(PREFIXO + chave, JSON.stringify(valor));
  } catch {
    // Armazenamento bloqueado ou cheio: a lista só não lembra a escolha.
  }
}

/**
 * Estado que persiste no navegador. `aceitar` valida o que foi lido e devolve
 * o valor convertido, ou `undefined` para ignorar (ex.: dado de versão antiga).
 */
function useSalvo<T, S>(
  chave: string,
  inicial: T | (() => T),
  paraSalvar: (v: T) => S,
  aceitar: (bruto: unknown) => T | undefined,
): [T, Dispatch<SetStateAction<T>>] {
  const [valor, setValor] = useState<T>(inicial);
  const carregado = useRef(false);
  const aceitarRef = useRef(aceitar);
  aceitarRef.current = aceitar;

  useEfeitoAntesDaPintura(() => {
    const bruto = ler(chave);
    if (bruto !== undefined) {
      const convertido = aceitarRef.current(bruto);
      if (convertido !== undefined) setValor(convertido);
    }
    carregado.current = true;
  }, [chave]);

  const paraSalvarRef = useRef(paraSalvar);
  paraSalvarRef.current = paraSalvar;

  useEffect(() => {
    if (carregado.current) gravar(chave, paraSalvarRef.current(valor));
  }, [chave, valor]);

  return [valor, setValor];
}

/** Um valor simples (texto, número, booleano). Só aceita o que estiver em `permitidos`, se dado. */
export function usePreferencia(
  lista: string,
  campo: string,
  inicial: boolean,
): [boolean, Dispatch<SetStateAction<boolean>>];
export function usePreferencia(
  lista: string,
  campo: string,
  inicial: number,
  permitidos?: readonly number[],
): [number, Dispatch<SetStateAction<number>>];
export function usePreferencia<T extends string>(
  lista: string,
  campo: string,
  inicial: T,
  permitidos?: readonly T[],
): [T, Dispatch<SetStateAction<T>>];
export function usePreferencia<T extends string | number | boolean>(
  lista: string,
  campo: string,
  inicial: T,
  permitidos?: readonly T[],
): [T, Dispatch<SetStateAction<T>>] {
  return useSalvo<T, T>(
    `${lista}:${campo}`,
    inicial,
    (v) => v,
    (bruto) => {
      if (typeof bruto !== typeof inicial) return undefined;
      if (permitidos && !permitidos.includes(bruto as T)) return undefined;
      return bruto as T;
    },
  );
}

/** Um conjunto de valores marcados, como as opções de um filtro. */
export function usePreferenciaSet<K extends string>(
  lista: string,
  campo: string,
  permitidos?: readonly K[],
): [Set<K>, Dispatch<SetStateAction<Set<K>>>] {
  return useSalvo<Set<K>, K[]>(
    `${lista}:${campo}`,
    () => new Set<K>(),
    (v) => [...v],
    (bruto) => {
      if (!Array.isArray(bruto)) return undefined;
      const itens = bruto.filter(
        (x): x is K => typeof x === "string" && (!permitidos || permitidos.includes(x as K)),
      );
      return new Set(itens);
    },
  );
}

/**
 * Colunas visíveis da tabela. Guarda as colunas *ocultas*, para que uma coluna
 * nova criada depois apareça por padrão em vez de sumir.
 */
export function useColunasVisiveis<K extends string>(
  lista: string,
  todas: readonly K[],
): [Set<K>, Dispatch<SetStateAction<Set<K>>>] {
  const todasRef = useRef(todas);
  todasRef.current = todas;
  const paraSalvar = useCallback(
    (visiveis: Set<K>) => todasRef.current.filter((c) => !visiveis.has(c)),
    [],
  );
  return useSalvo<Set<K>, K[]>(
    `${lista}:colunas-ocultas`,
    () => new Set(todas),
    paraSalvar,
    (bruto) => {
      if (!Array.isArray(bruto)) return undefined;
      const ocultas = new Set(bruto.filter((x): x is string => typeof x === "string"));
      return new Set(todasRef.current.filter((c) => !ocultas.has(c)));
    },
  );
}
