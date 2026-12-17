import type { PendenciaDto } from './pendencia';

export type DestinoPendencia = {
  rotulo: string;
  rota: string;
  consulta: Record<string, string> | null;
};

type PendenciaComIds = Pick<PendenciaDto, 'origem' | 'pessoaId' | 'vinculoId'>;

const ROTA_ASO = '/dp/aso';

/** Tela onde a pendência se resolve (texto do botão e rota). Sem destino possível, null. */
export function destinoDaPendencia(
  pendencia: PendenciaComIds,
): DestinoPendencia | null {
  switch (pendencia.origem) {
    case 'DOCUMENTO_VENCENDO':
      return pendencia.pessoaId
        ? {
            rotulo: 'Ver pessoa',
            rota: `/pessoas/${pendencia.pessoaId}`,
            consulta: null,
          }
        : null;
    case 'ATESTADO_SOMA':
      return {
        rotulo: 'Ver afastamentos',
        rota: '/dp/afastamentos',
        consulta: null,
      };
    case 'AFASTAMENTO_PRAZO':
      return {
        rotulo: 'Ver afastamento',
        rota: '/dp/afastamentos',
        consulta: null,
      };
    case 'CHECKLIST_PASSO_VENCIDO':
      return {
        rotulo: 'Ver checklist',
        rota: '/dp/checklists',
        consulta: null,
      };
    case 'ASO_VENCENDO':
      return { rotulo: 'Ver ASO', rota: ROTA_ASO, consulta: null };
    case 'ASO_RETORNO':
      return {
        rotulo: 'Registrar ASO',
        rota: ROTA_ASO,
        consulta: pendencia.vinculoId ? { novo: pendencia.vinculoId } : null,
      };
    case 'CAT_PRAZO':
      return { rotulo: 'Ver CAT', rota: '/dp/cat', consulta: null };
    case 'AUSENCIA_EM_FERIAS':
      return { rotulo: 'Ver ausências', rota: '/ausencias', consulta: null };
    case 'FOLHA_MESTRE_INCOMPLETO':
      // Abre a Pessoa (a aba Folha tem o mestre). Sem pessoa, sem destino.
      return pendencia.pessoaId
        ? {
            rotulo: 'Abrir mestre',
            rota: `/pessoas/${pendencia.pessoaId}`,
            consulta: null,
          }
        : null;
    case 'FOLHA_ATRASADA':
      // O servidor nao manda o id da competencia: leva a lista da Folha.
      return { rotulo: 'Ver competência', rota: '/folha', consulta: null };
    case 'OBRIGACAO_VENCENDO':
      // Aviso de ferias traz vinculo (vai a ausencia); FGTS e demais, so empresa (vai a Folha).
      return pendencia.vinculoId
        ? { rotulo: 'Ver ausência', rota: '/ausencias', consulta: null }
        : { rotulo: 'Ver folha', rota: '/folha', consulta: null };
    case 'FOLHA_TETO_HE':
      // Sem id da competencia no servidor: leva a Pessoa (aba Folha) para conferir.
      return pendencia.pessoaId
        ? {
            rotulo: 'Conferir na folha',
            rota: `/pessoas/${pendencia.pessoaId}`,
            consulta: null,
          }
        : null;
  }
}
