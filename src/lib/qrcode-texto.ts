/**
 * QR code para texto curto (um link), sem dependências. Complementa o
 * qrcode.ts (só dígitos, versão 1): aqui o modo é byte (UTF-8), nível de
 * correção M, versões 1 a 6 — até 106 bytes, o bastante para o link do
 * formulário de visitantes.
 *
 * Segue a norma ISO/IEC 18004; a estrutura acompanha o "QR Code generator
 * library" de Project Nayuki (MIT). Versões até 6 não têm bloco de
 * informação de versão, e todos os blocos de cada versão têm o mesmo tamanho.
 */

type Versao = { total: number; correcao: number; blocos: number; alinhamento: number[] };

// Nível M: codewords totais, codewords de correção por bloco, blocos e
// posições dos padrões de alinhamento.
const VERSOES: Record<number, Versao> = {
  1: { total: 26, correcao: 10, blocos: 1, alinhamento: [] },
  2: { total: 44, correcao: 16, blocos: 1, alinhamento: [6, 18] },
  3: { total: 70, correcao: 26, blocos: 1, alinhamento: [6, 22] },
  4: { total: 100, correcao: 18, blocos: 2, alinhamento: [6, 26] },
  5: { total: 134, correcao: 24, blocos: 2, alinhamento: [6, 30] },
  6: { total: 172, correcao: 16, blocos: 4, alinhamento: [6, 34] },
};

function multiplicar(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function divisorReedSolomon(grau: number): number[] {
  const r = new Array<number>(grau).fill(0);
  r[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = multiplicar(r[j]!, raiz);
      if (j + 1 < r.length) r[j] = r[j]! ^ r[j + 1]!;
    }
    raiz = multiplicar(raiz, 0x02);
  }
  return r;
}

function restoReedSolomon(dados: number[], divisor: number[]): number[] {
  const r = new Array<number>(divisor.length).fill(0);
  for (const b of dados) {
    const fator = b ^ r.shift()!;
    r.push(0);
    divisor.forEach((coef, i) => {
      r[i] = r[i]! ^ multiplicar(coef, fator);
    });
  }
  return r;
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

class Simbolo {
  readonly tamanho: number;
  modulos: Grade;
  fixos: Grade;

  constructor(readonly versao: number) {
    this.tamanho = versao * 4 + 17;
    const nova = () =>
      Array.from({ length: this.tamanho }, () => new Array<boolean>(this.tamanho).fill(false));
    this.modulos = nova();
    this.fixos = nova();
  }

  marcar(x: number, y: number, escuro: boolean) {
    this.modulos[y]![x] = escuro;
    this.fixos[y]![x] = true;
  }

  desenharFixos() {
    const n = this.tamanho;
    for (let i = 0; i < n; i++) {
      this.marcar(6, i, i % 2 === 0);
      this.marcar(i, 6, i % 2 === 0);
    }
    for (const [cx, cy] of [
      [3, 3],
      [n - 4, 3],
      [3, n - 4],
    ] as const) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= n || y >= n) continue;
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          this.marcar(x, y, dist !== 2 && dist !== 4);
        }
      }
    }
    const pos = VERSOES[this.versao]!.alinhamento;
    const ultimo = pos.length - 1;
    pos.forEach((cx, i) => {
      pos.forEach((cy, j) => {
        // Pula os três cantos dos localizadores.
        if ((i === 0 && j === 0) || (i === 0 && j === ultimo) || (i === ultimo && j === 0)) return;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            this.marcar(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      });
    });
    this.desenharFormato(0);
  }

  desenharFormato(mascara: number) {
    const n = this.tamanho;
    const dados = (0b00 << 3) | mascara; // nível M = 00
    let resto = dados;
    for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
    const bits = ((dados << 10) | resto) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) this.marcar(8, i, bit(i));
    this.marcar(8, 7, bit(6));
    this.marcar(8, 8, bit(7));
    this.marcar(7, 8, bit(8));
    for (let i = 9; i < 15; i++) this.marcar(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) this.marcar(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) this.marcar(8, n - 15 + i, bit(i));
    this.marcar(8, n - 8, true); // módulo escuro
  }

  desenharCodewords(codewords: number[]) {
    const n = this.tamanho;
    let i = 0;
    for (let direita = n - 1; direita >= 1; direita -= 2) {
      if (direita === 6) direita = 5;
      for (let vert = 0; vert < n; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = direita - j;
          const subindo = ((direita + 1) & 2) === 0;
          const y = subindo ? n - 1 - vert : vert;
          if (!this.fixos[y]![x] && i < codewords.length * 8) {
            this.modulos[y]![x] = ((codewords[i >>> 3]! >>> (7 - (i & 7))) & 1) !== 0;
            i++;
          }
        }
      }
    }
  }

  aplicarMascara(mascara: number) {
    const teste = MASCARAS[mascara]!;
    for (let y = 0; y < this.tamanho; y++) {
      for (let x = 0; x < this.tamanho; x++) {
        if (!this.fixos[y]![x] && teste(x, y)) this.modulos[y]![x] = !this.modulos[y]![x];
      }
    }
  }

  penalidade(): number {
    const n = this.tamanho;
    const m = this.modulos;
    let pontos = 0;
    const em = (i: number, j: number, porLinha: boolean) => (porLinha ? m[i]![j]! : m[j]![i]!);
    for (const porLinha of [true, false]) {
      for (let i = 0; i < n; i++) {
        let corrida = 1;
        for (let j = 1; j < n; j++) {
          if (em(i, j, porLinha) === em(i, j - 1, porLinha)) {
            corrida++;
            if (corrida === 5) pontos += 3;
            else if (corrida > 5) pontos += 1;
          } else corrida = 1;
        }
        for (let j = 0; j + 11 <= n; j++) {
          let seq = "";
          for (let k = 0; k < 11; k++) seq += em(i, j + k, porLinha) ? "1" : "0";
          if (seq === "10111010000" || seq === "00001011101") pontos += 40;
        }
      }
    }
    for (let y = 0; y < n - 1; y++) {
      for (let x = 0; x < n - 1; x++) {
        const c = m[y]![x];
        if (c === m[y]![x + 1] && c === m[y + 1]![x] && c === m[y + 1]![x + 1]) pontos += 3;
      }
    }
    const escuros = m.reduce((s, l) => s + l.filter(Boolean).length, 0);
    pontos += Math.floor(Math.abs((escuros * 20) / (n * n) - 10)) * 10;
    return pontos;
  }
}

/** Codewords de dados (modo byte) para a versão, com terminador e preenchimento. */
function codewordsDeDados(bytes: Uint8Array, capacidade: number): number[] {
  const bits: number[] = [];
  const anexar = (valor: number, quantidade: number) => {
    for (let i = quantidade - 1; i >= 0; i--) bits.push((valor >>> i) & 1);
  };
  anexar(0b0100, 4); // modo byte
  anexar(bytes.length, 8); // contagem (versões 1 a 9)
  for (const b of bytes) anexar(b, 8);
  const totalBits = capacidade * 8;
  anexar(0, Math.min(4, totalBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  for (let pad = 0xec; bits.length < totalBits; pad ^= 0xec ^ 0x11) anexar(pad, 8);
  const saida: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    saida.push(bits.slice(i, i + 8).reduce((acc, b) => (acc << 1) | b, 0));
  }
  return saida;
}

/** Divide em blocos, calcula a correção de cada um e intercala. */
function intercalar(dados: number[], v: Versao): number[] {
  const porBloco = dados.length / v.blocos;
  const divisor = divisorReedSolomon(v.correcao);
  const blocos = Array.from({ length: v.blocos }, (_, i) =>
    dados.slice(i * porBloco, (i + 1) * porBloco),
  );
  const correcoes = blocos.map((b) => restoReedSolomon(b, divisor));
  const saida: number[] = [];
  for (let i = 0; i < porBloco; i++) for (const b of blocos) saida.push(b[i]!);
  for (let i = 0; i < v.correcao; i++) for (const c of correcoes) saida.push(c[i]!);
  return saida;
}

/**
 * Matriz do QR code (true = módulo escuro) para um texto de até 106 bytes
 * em UTF-8. Escolhe a menor versão que cabe e a máscara de menor penalidade.
 */
export function qrCodeTexto(texto: string): boolean[][] {
  const bytes = new TextEncoder().encode(texto);
  let versao = 0;
  for (let v = 1; v <= 6; v++) {
    const info = VERSOES[v]!;
    const capacidade = info.total - info.correcao * info.blocos;
    if (4 + 8 + bytes.length * 8 <= capacidade * 8) {
      versao = v;
      break;
    }
  }
  if (versao === 0) throw new Error("Texto longo demais para o QR code (máximo 106 bytes).");
  const info = VERSOES[versao]!;
  const capacidade = info.total - info.correcao * info.blocos;
  const codewords = intercalar(codewordsDeDados(bytes, capacidade), info);

  let melhor: Grade | null = null;
  let menor = Infinity;
  for (let mascara = 0; mascara < MASCARAS.length; mascara++) {
    const s = new Simbolo(versao);
    s.desenharFixos();
    s.desenharCodewords(codewords);
    s.aplicarMascara(mascara);
    s.desenharFormato(mascara);
    const p = s.penalidade();
    if (p < menor) {
      menor = p;
      melhor = s.modulos;
    }
  }
  return melhor!;
}
