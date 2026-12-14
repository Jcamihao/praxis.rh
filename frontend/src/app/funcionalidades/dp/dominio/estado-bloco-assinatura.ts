import {
  situacaoDoSelo,
  TEXTOS_MOTIVO_INVALIDA,
  type SituacaoAssinatura,
  type SituacaoSelo,
} from './assinatura';
import { SO_ADMINISTRADORES_ASSINAM } from './textos-dp';

export type TipoAssinado = 'ASO' | 'PGR';

export const TEXTO_SEM_ASSINATURA = 'Ainda sem assinatura.';
export const TEXTO_ROTULO_INTEGRO = 'Conteúdo íntegro';
export const TEXTO_ASSINATURA_SEM_EFEITO = 'A assinatura deixou de valer.';
export const TEXTO_REGISTRO_CORRIGIDO =
  'Este registro foi corrigido e ficou guardado.';
export const MOTIVO_ASO_CORRIGIDO = 'ASO corrigido não pode ser assinado.';

export type EntradaBlocoAssinatura = {
  tipo: TipoAssinado;
  situacao: SituacaoAssinatura;
  corrigido: boolean;
  ehAdmin: boolean;
};

/** O que o bloco de assinatura mostra: selo, quem assinou, aviso do servidor e a ação (ou o motivo de não haver). */
export type EstadoBlocoAssinatura = {
  selo: SituacaoSelo;
  rotuloSelo: string | null;
  linha: string;
  aviso: string | null;
  detalheAviso: string;
  rotuloAcao: string | null;
  motivo: string | null;
};

const SEM_AVISO = { aviso: null, detalheAviso: '' };

function dois(n: number): string {
  return String(n).padStart(2, '0');
}

/** AAAA-MM-DDTHH:mm:ss.sssZ para dd/mm/aaaa hh:mm no relógio local. */
export function dataHoraDaAssinatura(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  const dia = `${dois(data.getDate())}/${dois(data.getMonth() + 1)}/${data.getFullYear()}`;
  return `${dia} ${dois(data.getHours())}:${dois(data.getMinutes())}`;
}

function quemAssinou(situacao: SituacaoAssinatura): string {
  const assinatura = situacao.assinatura;
  if (!assinatura) return TEXTO_SEM_ASSINATURA;
  const quando = dataHoraDaAssinatura(assinatura.assinadoEm);
  const quem = assinatura.assinadoPorNome.trim();
  return [
    quem ? `Assinado por ${quem}` : 'Assinado',
    quando ? `em ${quando}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function acaoDeAssinar(
  ehAdmin: boolean,
  rotulo: string,
): Pick<EstadoBlocoAssinatura, 'rotuloAcao' | 'motivo'> {
  return ehAdmin
    ? { rotuloAcao: rotulo, motivo: null }
    : { rotuloAcao: null, motivo: SO_ADMINISTRADORES_ASSINAM };
}

/** Regras do bloco para ASO e PGR: só ADMIN assina; ASO corrigido nunca; assinatura que deixou de valer pode ser refeita. */
export function estadoDoBlocoAssinatura(
  entrada: EntradaBlocoAssinatura,
): EstadoBlocoAssinatura {
  const { tipo, situacao, corrigido, ehAdmin } = entrada;
  const selo = situacaoDoSelo(situacao, tipo === 'ASO' && corrigido);
  const linha = quemAssinou(situacao);
  switch (selo) {
    case 'ok':
      return {
        selo,
        rotuloSelo: TEXTO_ROTULO_INTEGRO,
        linha,
        ...SEM_AVISO,
        rotuloAcao: null,
        motivo: null,
      };
    case 'alterado':
      return {
        selo,
        rotuloSelo: null,
        linha,
        aviso: TEXTOS_MOTIVO_INVALIDA.CONTEUDO_ALTERADO,
        detalheAviso: TEXTO_ASSINATURA_SEM_EFEITO,
        ...acaoDeAssinar(ehAdmin, 'Assinar de novo'),
      };
    case 'invalido':
      return {
        selo,
        rotuloSelo: null,
        linha,
        aviso: TEXTOS_MOTIVO_INVALIDA.SELO_INVALIDO,
        detalheAviso: '',
        rotuloAcao: null,
        motivo: null,
      };
    case 'corrigido':
      return {
        selo,
        rotuloSelo: null,
        linha: TEXTO_REGISTRO_CORRIGIDO,
        ...SEM_AVISO,
        rotuloAcao: null,
        motivo: MOTIVO_ASO_CORRIGIDO,
      };
    default:
      return {
        selo,
        rotuloSelo: null,
        linha,
        ...SEM_AVISO,
        ...acaoDeAssinar(ehAdmin, 'Assinar'),
      };
  }
}
