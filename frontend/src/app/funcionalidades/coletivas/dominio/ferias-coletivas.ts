import type { ErroApi } from '../../../nucleo/http/erro-api';

/** Situação da campanha de férias coletivas (CONTRATO-FERIAS-COLETIVAS). */
export type SituacaoColetiva = 'PLANEJADA' | 'APLICADA' | 'CANCELADA';

/** Quem recebe o aviso da campanha. Os rótulos ficam em ROTULO_DESTINATARIO. */
export const DESTINATARIOS_AVISO = [
  'MINISTERIO',
  'SINDICATO',
  'LOCAL',
] as const;
export type DestinatarioAviso = (typeof DESTINATARIOS_AVISO)[number];

/** Forma pública da campanha (FeriasColetivaDto). A API nunca devolve nomes de pessoa. */
export type FeriasColetivaDto = {
  id: string;
  empresaClienteId: string;
  inicio: string;
  fim: string;
  situacao: SituacaoColetiva;
  avisoMinisterioEm: string | null;
  avisoSindicatoEm: string | null;
  avisoLocalEm: string | null;
  criadoEm: string;
  aplicadoEm: string | null;
  canceladoEm: string | null;
};

/** Situação de um aviso na prévia: falta, saiu depois do prazo, ou está em dia. */
export type SituacaoPendencia = 'FALTA' | 'TARDIO' | 'EM_DIA';

export type PendenciaAviso = {
  destinatario: DestinatarioAviso;
  situacao: SituacaoPendencia;
  prazo: string;
  atrasado?: boolean;
};

/** GET /ferias-coletivas/:id: a campanha com a pré-visualização da aplicação. */
export type PreviaFeriasColetivas = FeriasColetivaDto & {
  prazoAviso: string;
  pendencias: PendenciaAviso[];
  contagens: {
    integrais: number;
    proporcionais: number;
    inelegiveis: number;
    comConflito: number;
  };
  vinculoIdsComConflito: string[];
};

/** POST /ferias-coletivas/:id/aplicar: recibo idempotente da aplicação. */
export type ReciboAplicacao = {
  id: string;
  situacao: 'APLICADA';
  criadas: number;
  proporcionais: number;
  comConflito: number;
  inelegiveis: number;
  /** As pendências de aviso que sobraram (backend devolve os objetos, não um número). */
  pendencias: PendenciaAviso[];
};

/** POST /ferias-coletivas/:id/cancelar: ausenciasRegistradas > 0 fica registrado (não desfaz). */
export type CancelamentoFeriasColetivas = FeriasColetivaDto & {
  ausenciasCanceladas: number;
  ausenciasRegistradas: number;
};

/** Corpo de POST /ferias-coletivas. */
export type NovaColetiva = {
  empresaClienteId: string;
  inicio: string;
  fim: string;
};

export const ROTULO_SITUACAO: Record<SituacaoColetiva, string> = {
  PLANEJADA: 'Planejada',
  APLICADA: 'Aplicada',
  CANCELADA: 'Cancelada',
};

export const ROTULO_DESTINATARIO: Record<DestinatarioAviso, string> = {
  MINISTERIO: 'Ministério do Trabalho',
  SINDICATO: 'Sindicato',
  LOCAL: 'Aviso afixado no local',
};

export const ROTULO_PENDENCIA: Record<SituacaoPendencia, string> = {
  FALTA: 'Falta registrar',
  TARDIO: 'Registrado depois do prazo',
  EM_DIA: 'Em dia',
};

/** Data do aviso já registrada no campo correspondente do DTO. */
export function avisoRegistradoEm(
  dto: FeriasColetivaDto,
  destinatario: DestinatarioAviso,
): string | null {
  if (destinatario === 'MINISTERIO') return dto.avisoMinisterioEm;
  if (destinatario === 'SINDICATO') return dto.avisoSindicatoEm;
  return dto.avisoLocalEm;
}

/**
 * O que vale para um destinatário na tela: o que a API devolve em `pendencias`;
 * depois de um POST de aviso a rota não traz pendências novas, e a tela recalcula
 * daqui (em dia até o prazo, tardio depois dele).
 */
export function situacaoDoAviso(
  previa: PreviaFeriasColetivas,
  destinatario: DestinatarioAviso,
): PendenciaAviso | null {
  return previa.pendencias.find((p) => p.destinatario === destinatario) ?? null;
}

/** Recalcula a pendência de um destinatário depois de registrar o aviso em `em`. */
export function pendenciaAposRegistro(
  pendencia: PendenciaAviso,
  em: string,
): PendenciaAviso {
  const tardio = em > pendencia.prazo;
  return {
    ...pendencia,
    situacao: tardio ? 'TARDIO' : 'EM_DIA',
    atrasado: tardio ? true : undefined,
  };
}

/** Mensagens de erro de POST /ferias-coletivas (texto do backend, sem acento) para texto legível. */
export const MENSAGENS_ERRO_CRIACAO: ReadonlyMap<string, string> = new Map([
  ['empresaClienteId invalido', 'Escolha a empresa.'],
  ['inicio invalido', 'Data de início inválida. Use dd/mm/aaaa.'],
  ['fim invalido', 'Data de fim inválida. Use dd/mm/aaaa.'],
  [
    'data do periodo invalida',
    'O período tem um dia que não existe no calendário. Confira as datas.',
  ],
  [
    'fim anterior ao inicio do periodo coletivo',
    'O fim precisa ser no mesmo dia ou depois do início.',
  ],
  [
    'periodo coletivo deve ter ao menos 10 dias',
    'O período coletivo precisa ter ao menos 10 dias.',
  ],
  [
    'periodo coletivo sobrepoe outro periodo coletivo',
    'Este período se sobrepõe a outro período coletivo desta empresa.',
  ],
  [
    'limite de 2 periodos coletivos por ano civil atingido',
    'Este ano já tem 2 períodos coletivos. Cancele um deles antes de criar outro.',
  ],
]);

/** Mensagens das rotas de aviso, aplicar e cancelar. */
export const MENSAGENS_ERRO_ACAO: ReadonlyMap<string, string> = new Map([
  ['destinatario invalido', 'Destinatário inválido. Recarregue a tela.'],
  [
    'data do aviso nao pode ser futura',
    'A data do aviso não pode ser no futuro.',
  ],
  [
    'avisos so podem ser registrados com a campanha planejada',
    'Só dá para registrar aviso com a campanha planejada.',
  ],
  [
    'campanha cancelada nao pode ser aplicada',
    'Campanha cancelada não pode ser aplicada.',
  ],
  [
    'avisos obrigatorios pendentes',
    'Registre os avisos obrigatórios antes de aplicar.',
  ],
]);

export const FALHA_CRIACAO = 'Não deu para criar o período coletivo.';
export const FALHA_AVISO = 'Não deu para registrar o aviso.';
export const FALHA_APLICAR = 'Não deu para aplicar as férias coletivas.';
export const FALHA_CANCELAR = 'Não deu para cancelar a campanha.';

/**
 * Falha das rotas de férias coletivas para a tela: mensagem conhecida vira texto
 * legível; 400/409 desconhecida mantém a mensagem genérica com o texto do
 * backend (nunca vazio); o resto cai no padrão da ação.
 */
export function mensagemDeErroColetivas(
  falha: unknown,
  tabela: ReadonlyMap<string, string>,
  padrao: string,
): string {
  const erro = falha as Partial<ErroApi> | null;
  if ((erro?.status === 400 || erro?.status === 409) && erro.mensagem) {
    const conhecida = tabela.get(erro.mensagem);
    if (conhecida) return conhecida;
    return `${padrao} (${erro.mensagem})`;
  }
  if (erro?.status === 403)
    return 'Você não tem acesso a este módulo. Fale com o administrador.';
  if (erro?.status === 429) return 'Muitas tentativas. Tente mais tarde.';
  if (erro?.status === 0)
    return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  return padrao;
}
