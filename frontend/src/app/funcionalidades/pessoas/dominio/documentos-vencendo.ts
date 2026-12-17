/** Chips do filtro "Vencendo em" da lista de Pessoas (dias). */
export const DIAS_VENCENDO = [15, 30, 60] as const;
export type DiasVencendo = (typeof DIAS_VENCENDO)[number];

export type SituacaoDocumentoVencendo = 'VENCIDO' | 'VENCE_HOJE' | 'A_VENCER';

/** Linha de GET /pessoas/vencendo: sem CPF, e-mail ou telefone. */
export type DocumentoVencendo = {
  vinculoId: string;
  pessoaId: string;
  pessoaNome: string;
  empresaClienteId: string;
  empresaNome: string;
  documentoId: string;
  tipo: string;
  /** AAAA-MM-DD. */
  validade: string;
  diasRestantes: number;
  situacao: SituacaoDocumentoVencendo;
};

export type ListaDocumentosVencendo = {
  dias: number;
  total: number;
  truncado: boolean;
  itens: DocumentoVencendo[];
};

/** Contagem do perfil da pessoa (DetalhePessoa.documentosVencimento). */
export type ContagemVencimento = { vencidos: number; aVencer30: number };

export type PilulaVencimento = { rotulo: string; tom: 'rosa' | 'amarelo' };

/** Pílula da linha da lista: vencido em rosa; a vencer em amarelo, com o limite do filtro escolhido. */
export function pilulaDoDocumento(
  item: Pick<DocumentoVencendo, 'situacao'>,
  dias: number,
): PilulaVencimento {
  if (item.situacao === 'VENCIDO') return { rotulo: 'Vencido', tom: 'rosa' };
  return { rotulo: `Vence em até ${dias} dias`, tom: 'amarelo' };
}

/** Pior caso do perfil: vencido vence a contagem de a vencer. Sem nenhum = sem pílula. */
export function pilulaDoPiorCaso(
  contagem: ContagemVencimento,
): PilulaVencimento | null {
  if (contagem.vencidos > 0) return { rotulo: 'Vencido', tom: 'rosa' };
  if (contagem.aVencer30 > 0) {
    return { rotulo: 'Vence em até 30 dias', tom: 'amarelo' };
  }
  return null;
}

/** "Documentos · 0 vencidos · 1 vence em até 30 dias", com singular e plural. */
export function resumoContagemVencimento(contagem: ContagemVencimento): string {
  const vencidos = contagem.vencidos === 1 ? 'vencido' : 'vencidos';
  const aVencer =
    contagem.aVencer30 === 1 ? 'vence em até 30 dias' : 'vencem em até 30 dias';
  return `${contagem.vencidos} ${vencidos} · ${contagem.aVencer30} ${aVencer}`;
}
