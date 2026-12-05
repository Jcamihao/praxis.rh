import { formatarDataIso } from '../../../compartilhado/data-iso';

export type SituacaoLembrete = 'ABERTO' | 'CONCLUIDO';

/** DTO do CONTRATO-LEMBRETES. `atrasado` e `diasAteVencer` vêm prontos do backend (fuso de São Paulo). */
export type Lembrete = {
  id: string;
  titulo: string;
  venceEm: string;
  admissaoId: string | null;
  situacao: SituacaoLembrete;
  atrasado: boolean;
  diasAteVencer: number;
  criadoEm: string;
  concluidoEm: string | null;
};

export type GrupoLembretes = {
  atrasados: Lembrete[];
  hoje: Lembrete[];
  proximos: Lembrete[];
  concluidos: Lembrete[];
};

export const TAMANHO_TITULO_MAX = 120;

/** Separa a lista na ordem da tela. A ordem de cada grupo é a da API (venceEm asc). */
export function agruparLembretes(
  abertos: Lembrete[],
  concluidos: Lembrete[],
): GrupoLembretes {
  return {
    atrasados: abertos.filter((l) => l.atrasado),
    hoje: abertos.filter((l) => !l.atrasado && l.diasAteVencer === 0),
    proximos: abertos.filter((l) => !l.atrasado && l.diasAteVencer > 0),
    concluidos,
  };
}

export type TomLembrete = 'atrasado' | 'hoje' | 'proximo' | 'concluido';

export type ErrosLembrete = { titulo?: string; data?: string };

const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_LONGOS = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];
const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

function partesIso(iso: string): [number, number, number] {
  const [a, m, d] = iso.split('-').map(Number);
  return [a, m, d];
}

function diaDaSemana(iso: string): number {
  const [a, m, d] = partesIso(iso);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** Tom da etiqueta de data: atrasado em amarelo, hoje em azul pastel, o resto sem fundo. */
export function tomDe(lembrete: Lembrete): TomLembrete {
  if (lembrete.situacao === 'CONCLUIDO') return 'concluido';
  if (lembrete.atrasado) return 'atrasado';
  return lembrete.diasAteVencer === 0 ? 'hoje' : 'proximo';
}

/** Etiqueta de data da linha, no texto do design. Usa `diasAteVencer` e `atrasado` da API. */
export function rotuloData(lembrete: Lembrete): string {
  if (lembrete.situacao !== 'CONCLUIDO') {
    if (lembrete.atrasado) {
      const dias = Math.abs(lembrete.diasAteVencer);
      return dias === 1 ? 'Atrasado há 1 dia' : `Atrasado há ${dias} dias`;
    }
    if (lembrete.diasAteVencer === 0) return 'Hoje';
  }
  return `${DIAS_CURTOS[diaDaSemana(lembrete.venceEm)]}, ${formatarDataIso(lembrete.venceEm).slice(0, 5)}`;
}

/** "Quinta, 3 de dezembro." para o subtítulo do grupo Hoje. */
export function dataPorExtenso(iso: string): string {
  const [, m, d] = partesIso(iso);
  return `${DIAS_LONGOS[diaDaSemana(iso)]}, ${d} de ${MESES[m - 1]}.`;
}

export function resumoAtrasados(total: number): string {
  return total ? `${total} com a data vencida.` : 'Tudo em dia.';
}

export function resumoConcluidos(total: number): string {
  return total === 1 ? '1 concluído.' : `${total} concluídos.`;
}

/** Máscara dd/mm/aaaa enquanto digita. */
export function mascararData(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 8);
  if (d.length > 4) return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
  if (d.length > 2) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return d;
}

export function isoParaBr(iso: string): string {
  return iso ? formatarDataIso(iso).replace('—', '') : '';
}

/** dd/mm/aaaa para AAAA-MM-DD; null se o dia não existe. */
export function brParaIso(br: string): string | null {
  const casa = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br);
  if (!casa) return null;
  const [, d, m, a] = casa;
  const data = new Date(Date.UTC(+a, +m - 1, +d));
  const existe =
    data.getUTCFullYear() === +a &&
    data.getUTCMonth() === +m - 1 &&
    data.getUTCDate() === +d;
  return existe ? `${a}-${m}-${d}` : null;
}

/** Validação do formulário (criar e editar); a API confere de novo. Vazio = tudo certo. */
export function validarLembrete(titulo: string, dataBr: string): ErrosLembrete {
  const erros: ErrosLembrete = {};
  const texto = titulo.trim();
  if (!texto) erros.titulo = 'Escreva o lembrete.';
  else if (texto.length > TAMANHO_TITULO_MAX) {
    erros.titulo = `Use até ${TAMANHO_TITULO_MAX} caracteres.`;
  }
  if (!dataBr) erros.data = 'Informe a data.';
  else if (!brParaIso(dataBr)) erros.data = 'Data inválida. Use dd/mm/aaaa.';
  return erros;
}
