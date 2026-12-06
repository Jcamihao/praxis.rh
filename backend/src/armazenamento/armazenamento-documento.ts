import type { Prisma } from '@prisma/client';

// Token de injecao da camada de armazenamento de documentos.
export const ARMAZENAMENTO_DOCUMENTO = 'ARMAZENAMENTO_DOCUMENTO';

// Guarda e le documentos cifrados. Todo metodo recebe a transacao `tx` do chamador, que ja tem o
// contexto do escritorio (TenantPrismaService.run). Nao valida tamanho nem tipo do conteudo.
export interface ArmazenamentoDocumento {
  // Gera o id, cifra com AAD que inclui o id e grava. Devolve o id.
  gravar(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    dados: Buffer,
  ): Promise<string>;
  // Devolve os bytes originais, ou null se o id nao existe neste escritorio.
  // Falha de decifragem (valor copiado ou adulterado) lanca erro.
  ler(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    id: string,
  ): Promise<Buffer | null>;
  // true se apagou; false se o id nao existe neste escritorio.
  apagar(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    id: string,
  ): Promise<boolean>;
}
