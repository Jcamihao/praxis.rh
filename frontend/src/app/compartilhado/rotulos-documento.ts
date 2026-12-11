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

/** Código do tipo padrão cujo rótulo é o texto (para gravar o que foi renomeado); null se não é padrão. */
export function codigoDoRotulo(rotulo: string): string | null {
  const alvo = rotulo.trim();
  if (!alvo) return null;
  for (const [codigo, rotuloPadrao] of Object.entries(ROTULOS_TIPO))
    if (rotuloPadrao === alvo) return codigo;
  return null;
}
