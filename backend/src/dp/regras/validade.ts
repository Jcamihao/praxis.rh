import { numeroDoDia, somarDias } from '../../comum/datas';
import type { TipoAso } from '../campos-aso';
import type { LinhaPeriodicidade } from './periodicidade';

export type { LinhaPeriodicidade };

// Motor puro da validade do ASO (design fase 2, task 4). Nada de Prisma nem relogio interno:
// ASOs validas (a service filtra as corrigidas), periodicidade aplicada, ocupantes e
// afastamentos entram como dado; `hoje` entra por parametro.

export type AsoParaValidade = {
  id: string;
  tipo: TipoAso;
  realizadaEm: string;
};
export type Ocupante = {
  id: string;
  inicio: string;
  fim: string | null;
  causa: 'FERIAS' | 'AFASTAMENTO';
};
export type AfastamentoParaValidade = {
  id: string;
  inicio: string;
  fim: string | null;
  especie: 'AUXILIO_DOENCA' | 'ACIDENTE_TRABALHO' | 'MATERNIDADE' | 'OUTRA';
};
export type DerivacaoSaude = {
  asoSemeadoraId: string | null;
  venceEm: string | null;
  adiadoPara: string | null;
  causaAdiamento: Ocupante['causa'] | null;
  retornoPendente: { afastamentoId: string; retornoEm: string } | null;
  semAsoValido: boolean;
};

const TIPOS_SEMEADORES: readonly TipoAso[] = [
  'ADMISSIONAL',
  'PERIODICO',
  'MUDANCA_RISCO',
];
const MINIMO_DIAS_RETORNO = 30;

// Meses civis com clamp de fim de mes (31/01 + 1m = 28/02; bissexto = 29/02). comum/datas nao
// tem soma de meses e trazer Date cru para la nao vale — o clamp e todo aqui.
export function addMeses(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const total = ano * 12 + (mes - 1) + meses;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  const ultimoDia = new Date(Date.UTC(novoAno, novoMes, 0)).getUTCDate();
  const novoDia = Math.min(dia, ultimoDia);
  const fix = (n: number): string => String(n).padStart(2, '0');
  return `${String(novoAno).padStart(4, '0')}-${fix(novoMes)}-${fix(novoDia)}`;
}

export function derivarSaude(
  asos: AsoParaValidade[],
  linha: LinhaPeriodicidade,
  ocupantes: Ocupante[],
  afastamentos: AfastamentoParaValidade[],
  hoje: string,
): DerivacaoSaude {
  const semente = escolherSemeadora(asos);
  const bruto =
    semente === null
      ? null
      : addMeses(semente.realizadaEm, linha.mesesValidade);
  const adiada = bruto === null ? null : cadeiaContendo(ocupantes, bruto);
  const adiadoPara =
    adiada === null
      ? null
      : adiada.fimCadeia === null
        ? null
        : somarDias(adiada.fimCadeia, 1);
  const causaAdiamento = adiada === null ? null : adiada.causa;
  const venceEm = bruto === null ? null : (adiadoPara ?? bruto);
  const semAsoValido =
    semente === null ||
    (adiadoPara !== null
      ? adiadoPara < hoje
      : causaAdiamento === null && venceEm !== null && venceEm < hoje);
  return {
    asoSemeadoraId: semente?.id ?? null,
    venceEm,
    adiadoPara,
    causaAdiamento,
    retornoPendente: retornoPendente(asos, afastamentos),
    semAsoValido,
  };
}

function escolherSemeadora(asos: AsoParaValidade[]): AsoParaValidade | null {
  const semeaveis = asos
    .filter((a) => TIPOS_SEMEADORES.includes(a.tipo))
    .sort((a, b) =>
      a.realizadaEm !== b.realizadaEm
        ? a.realizadaEm < b.realizadaEm
          ? 1
          : -1
        : a.id < b.id
          ? -1
          : 1,
    );
  return semeaveis[0] ?? null;
}

// Periodos que contem a data e os encadeados por toque (inicio <= fim da cadeia + 1 dia).
// Cadeia com periodo aberto nao tem destino conhecido (fimCadeia null): a postergacao espera
// o fechamento, com a causa registrada — a pendencia espera, nunca some.
function cadeiaContendo(
  ocupantes: Ocupante[],
  data: string,
): { fimCadeia: string | null; causa: Ocupante['causa'] } | null {
  {
    const membros = ocupantes.filter(
      (o) => o.inicio <= data && (o.fim === null || data <= o.fim),
    );
    if (membros.length === 0) return null;
    let mudou = true;
    while (mudou) {
      mudou = false;
      const fechados = membros.filter((o) => o.fim !== null);
      const fimAtual =
        membros.length - fechados.length > 0
          ? null
          : fechados.reduce(
              (max, o) => (o.fim! > max ? o.fim! : max),
              fechados[0]?.fim ?? data,
            );
      for (const o of ocupantes) {
        if (membros.includes(o)) continue;
        const tocaCadeia =
          fimAtual === null || o.inicio <= somarDias(fimAtual, 1);
        const naoPassouDaCadeia =
          fimAtual === null ||
          o.fim === null ||
          o.fim >= membrosMinimoInicio(membros);
        if (tocaCadeia && naoPassouDaCadeia) {
          membros.push(o);
          mudou = true;
        }
      }
    }
    const abertos = membros.filter((o) => o.fim === null);
    if (abertos.length > 0) {
      const causa =
        abertos.find((o) => o.causa === 'AFASTAMENTO') ?? abertos[0];
      return { fimCadeia: null, causa: causa.causa };
    }
    const ultimo = membros.reduce(
      (max, o) => (o.fim! > max.fim! ? o : max),
      membros[0],
    );
    return { fimCadeia: ultimo.fim, causa: ultimo.causa };
  }
}

function membrosMinimoInicio(membros: Ocupante[]): string {
  return membros.reduce(
    (min, o) => (o.inicio < min ? o.inicio : min),
    membros[0].inicio,
  );
}

// Gatilho de retorno: afastamento ENCERRADO de doenca/acidente com >= 30 dias corridos.
// Satisfeito por ASO RETORNO com realizadaEm >= retornoEm (o dia conta). Afastamento
// posterior que sobrepoe/encadeia o retornoEm desloca para o fim da cadeia. O mais recente
// (por fim) manda quando ha mais de um pendente.
function retornoPendente(
  asos: AsoParaValidade[],
  afastamentos: AfastamentoParaValidade[],
): DerivacaoSaude['retornoPendente'] {
  const disparaveis = afastamentos
    .filter(
      (a) =>
        a.fim !== null &&
        (a.especie === 'AUXILIO_DOENCA' || a.especie === 'ACIDENTE_TRABALHO') &&
        numeroDoDia(a.fim) - numeroDoDia(a.inicio) + 1 >= MINIMO_DIAS_RETORNO,
    )
    .sort((a, b) => (a.fim! < b.fim! ? 1 : -1));
  for (const a of disparaveis) {
    let retornoEm = somarDias(a.fim!, 1);
    const cadeia = new Set([a.id]);
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const b of afastamentos) {
        if (cadeia.has(b.id)) continue;
        if (b.inicio <= retornoEm && (b.fim === null || b.fim >= retornoEm)) {
          if (b.fim === null) return null; // cadeia ainda aberta: retorno sem data conhecida
          cadeia.add(b.id);
          retornoEm = somarDias(b.fim, 1);
          mudou = true;
        }
      }
    }
    const satisfeito = asos.some(
      (x) => x.tipo === 'RETORNO' && x.realizadaEm >= retornoEm,
    );
    if (satisfeito) return null;
    return { afastamentoId: a.id, retornoEm };
  }
  return null;
}
