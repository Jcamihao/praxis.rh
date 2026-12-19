import { brParaIso, isoParaBr } from '../../../compartilhado/data-br';
import type { DocumentoAdmissao } from './admissao-detalhe';
import type { StatusAdmissao } from './status-admissao';

/** Validade na linha do documento: data, "Sem validade" (aprovado sem data) ou travessão (ainda não aprovado). */
export function rotuloValidade(documento: DocumentoAdmissao): string {
  if (documento.validade) return isoParaBr(documento.validade);
  return documento.status === 'APROVADO' ? 'Sem validade' : '—';
}

/**
 * A validade só se corrige em documento APROVADO, em qualquer estado da admissão menos CANCELADA
 * (regra do backend). Quem não tem papel recebe 403 da API e a tela mostra a mensagem dela.
 */
export function podeEditarValidade(
  documento: DocumentoAdmissao,
  status: StatusAdmissao,
): boolean {
  return documento.status === 'APROVADO' && status !== 'CANCELADA';
}

export function textoBotaoValidade(documento: DocumentoAdmissao): string {
  return documento.validade ? 'Alterar validade' : 'Informar validade';
}

/**
 * Texto digitado (dd/mm/aaaa) para o corpo do PATCH. Vazio = limpar (null).
 * Data que não existe devolve `invalida`: não sai da tela.
 */
export function validadeParaEnvio(
  texto: string,
): { invalida: false; valor: string | null } | { invalida: true } {
  const limpo = texto.trim();
  if (!limpo) return { invalida: false, valor: null };
  const iso = brParaIso(limpo);
  if (!iso) return { invalida: true };
  return { invalida: false, valor: iso };
}

/** Recibo do PATCH de validade (ReciboValidade do backend). */
export type ReciboValidade = {
  documentoId: string;
  tipo: string;
  validade: string | null;
  diasRestantes: number | null;
  situacao: 'VENCIDO' | 'VENCE_HOJE' | 'A_VENCER' | null;
};
