import type { AdmissaoPublica } from './admissao-publica';
import { folhaVazia } from './dados-folha';
import { dadosPreenchidos, tudoCerto } from './situacao-final';

/** Etapa que a tela mostra para a admissão, sem contar o que o candidato está digitando. */
export type EtapaAdmissao =
  'FECHADA' | 'CONFIRMACAO' | 'DOCUMENTOS' | 'DADOS' | 'FOLHA';

export function etapaDaAdmissao(
  admissao: AdmissaoPublica,
  folhaPulada = false,
): EtapaAdmissao {
  if (!admissao.aberta) return 'FECHADA';
  if (!dadosPreenchidos(admissao.dados)) return 'DADOS';
  if (precisaDeFolha(admissao, folhaPulada)) return 'FOLHA';
  return temDocumentos(admissao) && tudoCerto(admissao)
    ? 'CONFIRMACAO'
    : 'DOCUMENTOS';
}

function precisaDeFolha(
  admissao: AdmissaoPublica,
  folhaPulada: boolean,
): boolean {
  return (
    admissao.perfil === 'PESSOA_FOLHA' &&
    !folhaPulada &&
    folhaVazia(admissao.folha)
  );
}

function temDocumentos(admissao: AdmissaoPublica): boolean {
  return admissao.documentos.length > 0;
}
