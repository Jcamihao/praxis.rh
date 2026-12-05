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

/** Texto do prazo para a linha. Não calcula data: usa `diasAteVencer` e `atrasado` da API. */
export function rotuloPrazo(lembrete: Lembrete): string {
  if (lembrete.situacao === 'CONCLUIDO') return 'Concluído.';
  if (lembrete.atrasado)
    return `Venceu em ${formatarDataIso(lembrete.venceEm)}.`;
  if (lembrete.diasAteVencer === 0) return 'Vence hoje.';
  if (lembrete.diasAteVencer === 1) return 'Vence amanhã.';
  return `Vence em ${lembrete.diasAteVencer} dias.`;
}

/** Validação do formulário; a API confere de novo. Retorna a mensagem ou null. */
export function validarNovoLembrete(
  titulo: string,
  venceEm: string,
): string | null {
  const texto = titulo.trim();
  if (!texto) return 'Escreva o que precisa ser feito.';
  if (texto.length > TAMANHO_TITULO_MAX) {
    return `Use até ${TAMANHO_TITULO_MAX} caracteres.`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(venceEm)) return 'Informe a data.';
  return null;
}

/** Dia civil de hoje em São Paulo, como AAAA-MM-DD (valor padrão do formulário). */
export function hojeIsoSaoPaulo(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}
