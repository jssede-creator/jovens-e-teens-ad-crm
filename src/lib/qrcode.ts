/**
 * Gerador de QR code sem dependências, só para o que o CRM precisa: códigos
 * numéricos curtos (o comprovante tem 13 dígitos). Usa a versão 1 (21×21),
 * modo numérico e correção de erro nível M, que cabe até 34 dígitos.
 *
 * Segue a norma ISO/IEC 18004; a estrutura acompanha o "QR Code generator
 * library" de Project Nayuki (MIT), reduzida à versão 1.
 */

const TAMANHO = 21;
const DADOS_V1_M = 16; // codewords de dados da versão 1-M
const CORRECAO_V1_M = 10; // codewords de correção da versão 1-M
const MAX_DIGITOS = 34;

/** Multiplicação no corpo finito GF(2^8) com o polinômio 0x11D. */
function multiplicar(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function divisorReedSolomon(grau: number): number[] {
  const resultado = new Array<number>(grau).fill(0);
  resultado[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < resultado.length; j++) {
      resultado[j] = multiplicar(resultado[j]!, raiz);
      if (j + 1 < resultado.length) resultado[j] = resultado[j]! ^ resultado[j + 1]!;
    }
    raiz = multiplicar(raiz, 0x02);
  }
  return resultado;
}

function restoReedSolomon(dados: number[], divisor: number[]): number[] {
  const resultado = new Array<number>(divisor.length).fill(0);
  for (const b of dados) {
    const fator = b ^ resultado.shift()!;
    resultado.push(0);
    divisor.forEach((coef, i) => {
      resultado[i] = resultado[i]! ^ multiplicar(coef, fator);
    });
  }
  return resultado;
}

/** Bits do conteúdo em modo numérico, já com terminador e preenchimento. */
function codewordsDeDados(digitos: string): number[] {
  const bits: number[] = [];
  const anexar = (valor: number, quantidade: number) => {
    for (let i = quantidade - 1; i >= 0; i--) bits.push((valor >>> i) & 1);
  };
  anexar(0b0001, 4); // modo numérico
  anexar(digitos.length, 10); // contagem de caracteres (versões 1 a 9)
  for (let i = 0; i < digitos.length; i += 3) {
    const grupo = digitos.slice(i, i + 3);
    anexar(Number(grupo), grupo.length * 3 + 1);
  }
  const capacidade = DADOS_V1_M * 8;
  anexar(0, Math.min(4, capacidade - bits.length)); // terminador
  while (bits.length % 8 !== 0) bits.push(0);
  for (let pad = 0xec; bits.length < capacidade; pad ^= 0xec ^ 0x11) anexar(pad, 8);

  const bytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    bytes.push(bits.slice(i, i + 8).reduce((acc, b) => (acc << 1) | b, 0));
  }
  return bytes;
}

const MASCARAS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

type Grade = boolean[][];

function novaGrade(): Grade {
  return Array.from({ length: TAMANHO }, () => new Array<boolean>(TAMANHO).fill(false));
}

/** Padrões fixos (localizadores, separadores, temporização, módulo escuro). */
function desenharFixos(modulos: Grade, fixos: Grade) {
  const marcar = (x: number, y: number, escuro: boolean) => {
    modulos[y]![x] = escuro;
    fixos[y]![x] = true;
  };
  for (let i = 0; i < TAMANHO; i++) {
    marcar(6, i, i % 2 === 0);
    marcar(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [TAMANHO - 4, 3],
    [3, TAMANHO - 4],
  ] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= TAMANHO || y >= TAMANHO) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        marcar(x, y, dist !== 2 && dist !== 4);
      }
    }
  }
  // Reserva a área do formato; o conteúdo entra em desenharFormato.
  desenharFormato(modulos, fixos, 0);
}

function desenharFormato(modulos: Grade, fixos: Grade, mascara: number) {
  const dados = (0b00 << 3) | mascara; // nível M = 00
  let resto = dados;
  for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
  const bits = ((dados << 10) | resto) ^ 0x5412;
  const bit = (i: number) => ((bits >>> i) & 1) !== 0;
  const marcar = (x: number, y: number, escuro: boolean) => {
    modulos[y]![x] = escuro;
    fixos[y]![x] = true;
  };

  for (let i = 0; i <= 5; i++) marcar(8, i, bit(i));
  marcar(8, 7, bit(6));
  marcar(8, 8, bit(7));
  marcar(7, 8, bit(8));
  for (let i = 9; i < 15; i++) marcar(14 - i, 8, bit(i));

  for (let i = 0; i < 8; i++) marcar(TAMANHO - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) marcar(8, TAMANHO - 15 + i, bit(i));
  marcar(8, TAMANHO - 8, true); // módulo escuro
}

/** Distribui os codewords em zigue-zague, de baixo para cima, pulando a coluna 6. */
function desenharCodewords(modulos: Grade, fixos: Grade, codewords: number[]) {
  let i = 0;
  for (let direita = TAMANHO - 1; direita >= 1; direita -= 2) {
    if (direita === 6) direita = 5;
    for (let vert = 0; vert < TAMANHO; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = direita - j;
        const subindo = ((direita + 1) & 2) === 0;
        const y = subindo ? TAMANHO - 1 - vert : vert;
        if (!fixos[y]![x] && i < codewords.length * 8) {
          modulos[y]![x] = ((codewords[i >>> 3]! >>> (7 - (i & 7))) & 1) !== 0;
          i++;
        }
      }
    }
  }
}

function aplicarMascara(modulos: Grade, fixos: Grade, mascara: number) {
  const teste = MASCARAS[mascara]!;
  for (let y = 0; y < TAMANHO; y++) {
    for (let x = 0; x < TAMANHO; x++) {
      if (!fixos[y]![x] && teste(x, y)) modulos[y]![x] = !modulos[y]![x];
    }
  }
}

/** Penalidade da norma: quanto menor, mais fácil de ler. */
function penalidade(m: Grade): number {
  let pontos = 0;
  const linha = (i: number, j: number, porLinha: boolean) => (porLinha ? m[i]![j]! : m[j]![i]!);

  for (const porLinha of [true, false]) {
    for (let i = 0; i < TAMANHO; i++) {
      let corrida = 1;
      for (let j = 1; j < TAMANHO; j++) {
        if (linha(i, j, porLinha) === linha(i, j - 1, porLinha)) {
          corrida++;
          if (corrida === 5) pontos += 3;
          else if (corrida > 5) pontos += 1;
        } else corrida = 1;
      }
      // Padrão parecido com o localizador: 1011101 com 4 claros de um lado.
      for (let j = 0; j + 11 <= TAMANHO; j++) {
        const seq = Array.from({ length: 11 }, (_, k) => (linha(i, j + k, porLinha) ? 1 : 0)).join(
          "",
        );
        if (seq === "10111010000" || seq === "00001011101") pontos += 40;
      }
    }
  }

  for (let y = 0; y < TAMANHO - 1; y++) {
    for (let x = 0; x < TAMANHO - 1; x++) {
      const c = m[y]![x];
      if (c === m[y]![x + 1] && c === m[y + 1]![x] && c === m[y + 1]![x + 1]) pontos += 3;
    }
  }

  const escuros = m.reduce((s, l) => s + l.filter(Boolean).length, 0);
  const total = TAMANHO * TAMANHO;
  pontos += Math.floor(Math.abs((escuros * 20) / total - 10)) * 10;
  return pontos;
}

/**
 * Matriz do QR code (true = módulo escuro) para um texto só de dígitos.
 * Lança erro se o texto tiver outra coisa ou passar de 34 dígitos.
 */
export function qrCodeNumerico(digitos: string): boolean[][] {
  if (!/^\d+$/.test(digitos) || digitos.length > MAX_DIGITOS) {
    throw new Error("O QR code aceita só até 34 dígitos.");
  }
  const dados = codewordsDeDados(digitos);
  const correcao = restoReedSolomon(dados, divisorReedSolomon(CORRECAO_V1_M));
  const codewords = [...dados, ...correcao];

  let melhor: Grade | null = null;
  let menorPenalidade = Infinity;
  for (let mascara = 0; mascara < MASCARAS.length; mascara++) {
    const modulos = novaGrade();
    const fixos = novaGrade();
    desenharFixos(modulos, fixos);
    desenharCodewords(modulos, fixos, codewords);
    aplicarMascara(modulos, fixos, mascara);
    desenharFormato(modulos, fixos, mascara);
    const p = penalidade(modulos);
    if (p < menorPenalidade) {
      menorPenalidade = p;
      melhor = modulos;
    }
  }
  return melhor!;
}
