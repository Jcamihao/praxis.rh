/** Origem de uma verba, como o backend manda (regras/origens-verba.ts). */
export type OrigemVerba = {
  tipo: 'PONTO_DIA' | 'AUSENCIA' | 'AFASTAMENTO';
  vinculoId: string;
  dia?: string;
  id?: string;
};

/** Origem pronta para a lista "De onde vem": rótulo e destino (null = texto, sem link). */
export type OrigemNaTela = {
  rotulo: string;
  rota: readonly unknown[] | null;
  consulta: Record<string, string> | null;
};

/** AAAA-MM-DD para dd/mm; null se a data não vier no formato. */
export function diaMesBr(dia: string | undefined): string | null {
  const casa = /^\d{4}-(\d{2})-(\d{2})$/.exec(dia ?? '');
  return casa ? `${casa[2]}/${casa[1]}` : null;
}

/** AAAA-MM-DD para AAAA-MM (mês do Ponto); null se a data não vier no formato. */
export function mesDoDia(dia: string | undefined): string | null {
  const casa = /^(\d{4}-\d{2})-\d{2}$/.exec(dia ?? '');
  return casa ? casa[1] : null;
}

/**
 * Uma origem vira rótulo e destino. Férias e afastamento não trazem o período na origem,
 * então o rótulo fica sem datas. Afastamento só tem link com o módulo DP ligado.
 */
export function origemParaTela(
  origem: OrigemVerba,
  dpLigado: boolean,
): OrigemNaTela {
  switch (origem.tipo) {
    case 'PONTO_DIA': {
      const dia = diaMesBr(origem.dia);
      const mes = mesDoDia(origem.dia);
      return {
        rotulo: dia ? `Ponto de ${dia}` : 'Ponto',
        rota: ['/ponto', origem.vinculoId],
        consulta: mes ? { mes } : null,
      };
    }
    case 'AUSENCIA':
      return { rotulo: 'Férias', rota: ['/ausencias'], consulta: null };
    case 'AFASTAMENTO':
      return {
        rotulo: 'Afastamento',
        rota: dpLigado && origem.id ? ['/dp/afastamentos', origem.id] : null,
        consulta: null,
      };
    default:
      return { rotulo: 'Origem', rota: null, consulta: null };
  }
}

/** Lista da verba. Sem origens (ou holerite antigo): lista vazia, e a seção não aparece. */
export function origensDaVerbaNaTela(
  origens: readonly OrigemVerba[] | null | undefined,
  dpLigado: boolean,
): OrigemNaTela[] {
  return (origens ?? []).map((origem) => origemParaTela(origem, dpLigado));
}
