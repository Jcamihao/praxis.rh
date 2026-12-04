import type { StatusAdmissao } from './status-admissao';

/** O que a tela pode oferecer em cada estado (espelha TELAS-R1 1.4 e TELAS-R2 1 e 7). */
export type AcoesPermitidas = {
  /** Conferir documentos (aprovar / marcar ilegível). */
  conferir: boolean;
  novoLink: boolean;
  cancelar: boolean;
  /** 'nao' esconde; 'primeira' pede o aviso; 'novamente' baixa sem confirmação. */
  exportar: 'nao' | 'primeira' | 'novamente';
};

export function acoesPermitidas(status: StatusAdmissao): AcoesPermitidas {
  switch (status) {
    case 'AGUARDANDO_CANDIDATO':
    case 'EM_CONFERENCIA':
      return {
        conferir: true,
        novoLink: true,
        cancelar: true,
        exportar: 'nao',
      };
    case 'COMPLETA':
      return {
        conferir: false,
        novoLink: false,
        cancelar: false,
        exportar: 'primeira',
      };
    case 'EXPORTADA':
      return {
        conferir: false,
        novoLink: false,
        cancelar: false,
        exportar: 'novamente',
      };
    case 'CANCELADA':
      return {
        conferir: false,
        novoLink: false,
        cancelar: false,
        exportar: 'nao',
      };
  }
}
