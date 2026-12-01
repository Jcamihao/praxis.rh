// Tipos de arquivo aceitos no envio do candidato. O tipo sai dos BYTES iniciais (assinatura), nunca da
// extensao do nome nem do cabecalho Content-Type.
export const TAMANHO_MAXIMO_ARQUIVO = 5 * 1024 * 1024;

export type TipoArquivo = 'application/pdf' | 'image/jpeg' | 'image/png';

const ASSINATURAS: readonly { tipo: TipoArquivo; bytes: Buffer }[] = [
  { tipo: 'application/pdf', bytes: Buffer.from('%PDF-') },
  { tipo: 'image/jpeg', bytes: Buffer.from([0xff, 0xd8, 0xff]) },
  {
    tipo: 'image/png',
    bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
];

export function detectarTipo(conteudo: Buffer): TipoArquivo | null {
  const achado = ASSINATURAS.find(({ bytes }) =>
    conteudo.subarray(0, bytes.length).equals(bytes),
  );
  return achado?.tipo ?? null;
}
