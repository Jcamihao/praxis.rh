import type { AdmissaoPublica } from './admissao-publica';
import { dadosPreenchidos, tudoCerto } from './situacao-final';

/** Etapa que a tela mostra para a admissão, sem contar o que o candidato está digitando. */
export type EtapaAdmissao = 'FECHADA' | 'CONFIRMACAO' | 'DOCUMENTOS' | 'DADOS';

export function etapaDaAdmissao(admissao: AdmissaoPublica): EtapaAdmissao {
  if (!admissao.aberta) return 'FECHADA';
  if (tudoCerto(admissao)) return 'CONFIRMACAO';
  return dadosPreenchidos(admissao.dados) ? 'DOCUMENTOS' : 'DADOS';
}
