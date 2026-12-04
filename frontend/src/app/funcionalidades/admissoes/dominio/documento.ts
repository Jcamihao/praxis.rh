import type { DocumentoAdmissao, StatusDocumento } from './admissao-detalhe';

/** Rótulos dos tipos padrão (CONTRATO-R1 §2.3). */
const ROTULOS_TIPO: Record<string, string> = {
  RG_CNH: 'RG ou CNH',
  CPF: 'CPF',
  COMPROVANTE_RESIDENCIA: 'Comprovante de residência',
  FOTO_3X4: 'Foto 3x4',
  CTPS: 'Carteira de trabalho (CTPS)',
  TITULO_ELEITOR: 'Título de eleitor',
  CERTIDAO: 'Certidão de nascimento ou casamento',
};

/** Códigos dos tipos padrão, para sugerir no modelo da empresa (CONTRATO-R1 §2.3). */
export const TIPOS_DOCUMENTO_PADRAO: readonly string[] =
  Object.keys(ROTULOS_TIPO);

/** Tipo fora da lista padrão mostra o código com a primeira letra maiúscula. */
export function rotuloTipo(tipo: string): string {
  return (
    ROTULOS_TIPO[tipo] ??
    tipo.charAt(0).toUpperCase() + tipo.slice(1).toLowerCase()
  );
}

const ROTULOS_STATUS: Record<StatusDocumento, string> = {
  PENDENTE: 'Falta',
  ENVIADO: 'Enviado, para conferir',
  APROVADO: 'Aprovado',
  ILEGIVEL: 'Ilegível',
};

export function rotuloStatusDocumento(status: StatusDocumento): string {
  return ROTULOS_STATUS[status];
}

export function tamanhoTexto(tamanho: number | null): string {
  if (tamanho === null) return '';
  return `${Math.max(1, Math.round(tamanho / 1024))} KB`;
}

export function podeAprovar(
  documento: DocumentoAdmissao,
  conferirPermitido: boolean,
): boolean {
  return conferirPermitido && documento.status === 'ENVIADO';
}

export function podeMarcarIlegivel(
  documento: DocumentoAdmissao,
  conferirPermitido: boolean,
): boolean {
  return (
    conferirPermitido &&
    (documento.status === 'ENVIADO' || documento.status === 'APROVADO')
  );
}

const EXTENSOES_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/** Nome do arquivo baixado pelo analista: tipo em minúsculas e extensão do mime. */
export function nomeArquivoDocumento(documento: DocumentoAdmissao): string {
  const extensao = (documento.mime && EXTENSOES_MIME[documento.mime]) ?? 'bin';
  return `${documento.tipo.toLowerCase()}.${extensao}`;
}
