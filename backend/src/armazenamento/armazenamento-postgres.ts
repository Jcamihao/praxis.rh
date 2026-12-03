import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import type { ArmazenamentoDocumento } from './armazenamento-documento';

const TABELA = 'Arquivo';
const COLUNA = 'conteudoCifrado';
const LOCAL_POSTGRES = 'POSTGRES';
const FORA_DO_POSTGRES =
  'documento guardado fora do Postgres: este armazenamento nao le esse local';

// Documento cifrado na tabela Arquivo. O id e gerado ANTES de cifrar, porque entra no AAD: um valor
// copiado para outra linha nao decifra. A string v1... vai como bytes UTF-8 na coluna BYTEA.
@Injectable()
export class ArmazenamentoPostgres implements ArmazenamentoDocumento {
  constructor(private readonly criptografia: CriptografiaService) {}

  async gravar(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    dados: Buffer,
  ): Promise<string> {
    const id = randomUUID();
    const aad = aadDe(TABELA, COLUNA, id, escritorioId);
    const cifrado = this.criptografia.cifrarBytes(escritorioId, dados, aad);
    await tx.arquivo.create({
      data: {
        id,
        escritorioId,
        conteudoCifrado: Buffer.from(cifrado, 'utf8'),
        local: LOCAL_POSTGRES,
      },
    });
    return id;
  }

  async ler(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    id: string,
  ): Promise<Buffer | null> {
    // WHERE com escritorioId alem do RLS: defesa dupla.
    const linha = await tx.arquivo.findFirst({
      where: { id, escritorioId },
    });
    if (!linha) return null;
    if (linha.local !== LOCAL_POSTGRES || linha.conteudoCifrado === null) {
      throw new Error(FORA_DO_POSTGRES);
    }
    const aad = aadDe(TABELA, COLUNA, id, escritorioId);
    const valor = Buffer.from(linha.conteudoCifrado).toString('utf8');
    return this.criptografia.decifrarBytes(escritorioId, valor, aad);
  }

  async apagar(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    id: string,
  ): Promise<boolean> {
    const { count } = await tx.arquivo.deleteMany({
      where: { id, escritorioId },
    });
    return count === 1;
  }
}
