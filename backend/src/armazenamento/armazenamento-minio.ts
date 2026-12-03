import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import type { ArmazenamentoDocumento } from './armazenamento-documento';
import type { RepositorioObjetos } from './repositorio-objetos';

const TABELA = 'Arquivo';
const COLUNA = 'conteudoCifrado';
const LOCAL_MINIO = 'MINIO';
// Mensagens fixas: nunca trazem chave, endpoint, credencial nem o erro original do repositorio.
const FALHA = {
  gravar: 'falha ao gravar documento no armazenamento',
  ler: 'falha ao ler documento no armazenamento',
  ausente: 'objeto do documento nao encontrado no armazenamento',
  foraDoMinio:
    'documento guardado fora do MinIO: este armazenamento nao le esse local',
};

// Chave do objeto no bucket: <escritorioId>/<arquivoId>. Gravar e ler usam a mesma regra.
export function chaveDoObjeto(escritorioId: string, arquivoId: string): string {
  return `${escritorioId}/${arquivoId}`;
}

// Bytes cifrados num objeto do MinIO; a linha em Arquivo guarda so o ponteiro (local MINIO).
// Ordem: cifra, envia o objeto, insere a linha. Se a insercao falhar, sobra objeto orfao (a
// limpeza remove). Apagar tira so a linha, pelo mesmo motivo.
// LIMITACAO ACEITA: cada modo le so o que ele mesmo gravou. Trocar PRAXIS_RH_ARMAZENAMENTO exige
// reenvio dos documentos (hoje so ha dado ficticio).
export class ArmazenamentoMinio implements ArmazenamentoDocumento {
  constructor(
    private readonly criptografia: CriptografiaService,
    private readonly objetos: RepositorioObjetos,
  ) {}

  async gravar(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    dados: Buffer,
  ): Promise<string> {
    const id = randomUUID();
    const cifrado = this.criptografia.cifrarBytes(
      escritorioId,
      dados,
      aadDe(TABELA, COLUNA, id, escritorioId),
    );
    await this.enviar(
      chaveDoObjeto(escritorioId, id),
      Buffer.from(cifrado, 'utf8'),
    );
    await tx.arquivo.create({
      data: { id, escritorioId, local: LOCAL_MINIO },
    });
    return id;
  }

  async ler(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    id: string,
  ): Promise<Buffer | null> {
    // WHERE com escritorioId alem do RLS: defesa dupla.
    const linha = await tx.arquivo.findFirst({ where: { id, escritorioId } });
    if (!linha) return null;
    if (linha.local !== LOCAL_MINIO || linha.conteudoCifrado) {
      throw new Error(FALHA.foraDoMinio);
    }
    const cifrado = await this.buscar(chaveDoObjeto(escritorioId, id));
    const aad = aadDe(TABELA, COLUNA, id, escritorioId);
    return this.criptografia.decifrarBytes(
      escritorioId,
      cifrado.toString('utf8'),
      aad,
    );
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

  private async enviar(chave: string, dados: Buffer): Promise<void> {
    try {
      await this.objetos.colocar(chave, dados);
    } catch {
      throw new Error(FALHA.gravar);
    }
  }

  private async buscar(chave: string): Promise<Buffer> {
    let dados: Buffer | null;
    try {
      dados = await this.objetos.obter(chave);
    } catch {
      throw new Error(FALHA.ler);
    }
    if (dados === null) throw new Error(FALHA.ausente);
    return dados;
  }
}
