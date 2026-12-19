/** O servidor barra afastamento que alcança férias agendada ou em gozo do vínculo. */
export const MENSAGEM_SERVIDOR_FERIAS =
  'vinculo tem ferias agendada ou em gozo';
export const MENSAGEM_SERVIDOR_SOBREPOSTO = 'afastamento sobreposto';
export const MENSAGEM_SERVIDOR_CONTEUDO_MUDOU =
  'conteudo mudou desde a leitura';
export const MENSAGEM_SERVIDOR_JA_ASSINADO = 'conteudo ja assinado';
export const MENSAGEM_SERVIDOR_ASO_CORRIGIDO =
  'aso corrigido nao pode ser assinado';

/**
 * Mensagem técnica do backend DP (minúscula, sem acento) para o texto do design.
 * Mapa único: só o que o design lista em "Erros reais". O resto cai no padrão da ação.
 */
const TEXTOS_DO_SERVIDOR: ReadonlyMap<string, string> = new Map([
  [MENSAGEM_SERVIDOR_SOBREPOSTO, 'Afastamento sobreposto.'],
  ['fim anterior ao inicio', 'Fim anterior ao início.'],
  [
    'afastamento aberto: feche para prorrogar',
    'Afastamento aberto: feche para prorrogar.',
  ],
  [
    'prorrogacao comeca antes do fim atual',
    'Prorrogação começa antes do fim atual.',
  ],
  ['prorrogacao nao avanca o fim', 'Prorrogação não avança o fim.'],
  ['afastamento ja encerrado', 'Afastamento já encerrado.'],
  ['afastamento em andamento', 'Afastamento em andamento.'],
  ['vinculo nao encontrado', 'Vínculo não encontrado.'],
  [MENSAGEM_SERVIDOR_FERIAS, 'Este período cruza as férias da pessoa.'],
  ['observacao com conteudo clinico', 'Observação com conteúdo clínico.'],
  [
    'vinculo tem afastamento em andamento',
    'Vínculo tem afastamento em andamento.',
  ],
  ['periodo ja coberto por afastamento', 'Período já coberto por afastamento.'],
  ['aso nao encontrado', 'ASO não encontrado.'],
  [MENSAGEM_SERVIDOR_ASO_CORRIGIDO, 'ASO corrigido não pode ser assinado.'],
  ['arquivo acima de 5 MB', 'Arquivo acima de 5 MB.'],
  ['arquivo vazio', 'Arquivo vazio.'],
  ['tipo de arquivo nao aceito', 'Tipo de arquivo não aceito.'],
  ['anexo nao encontrado', 'Anexo não encontrado.'],
  [MENSAGEM_SERVIDOR_CONTEUDO_MUDOU, 'Conteúdo mudou desde a leitura.'],
  [MENSAGEM_SERVIDOR_JA_ASSINADO, 'Conteúdo já assinado.'],
  ['cat ja enviada', 'CAT já enviada.'],
  ['cat nao encontrada', 'CAT não encontrada.'],
  ['natureza com conteudo clinico', 'Natureza com conteúdo clínico.'],
  ['passo ja concluido', 'Passo já concluído.'],
  ['passo nao esta concluido', 'Passo não está concluído.'],
  ['passo nao encontrado', 'Passo não encontrado.'],
  ['pgr nao encontrado', 'PGR não encontrado.'],
  ['agentes com conteudo clinico', 'Agentes com conteúdo clínico.'],
  ['override ja existente', 'Override já existente.'],
  [
    'so o ADMIN desfaz uma transcricao',
    'Só o administrador desfaz uma transmissão.',
  ],
  ['transicao nao existe', 'Essa mudança não é permitida agora.'],
  [
    'pagoEm anterior ao desligamento',
    'O pagamento não pode ser antes da data do desligamento.',
  ],
  [
    'desligamento concluido: reabra para limpar pagamento',
    'Reabra o desligamento antes de limpar o pagamento.',
  ],
  [
    'pagamento nao registrado',
    'Registre a data do pagamento antes de concluir.',
  ],
]);

/** Texto do design para a mensagem do servidor; undefined quando não é uma das conhecidas. */
export function traduzirMensagemDp(mensagem: string): string | undefined {
  return TEXTOS_DO_SERVIDOR.get(mensagem);
}
