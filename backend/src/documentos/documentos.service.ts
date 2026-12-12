import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  ARMAZENAMENTO_DOCUMENTO,
  type ArmazenamentoDocumento,
} from '../armazenamento/armazenamento-documento';
import {
  detectarTipo,
  TAMANHO_MAXIMO_ARQUIVO,
  type TipoArquivo,
} from './tipo-arquivo';

type Tx = Prisma.TransactionClient;

// Formato do tipo (contrato 3.2). Fora dele nem chega ao banco (NUL no texto derruba o Postgres).
const TIPO_RE = /^[A-Z0-9_]{1,40}$/;

// Vazio = 400, acima de 5 MB = 413, fora de PDF, JPEG e PNG = 415. Devolve o tipo confirmado.
function conferirConteudo(conteudo: Buffer): TipoArquivo {
  if (conteudo.length === 0) throw new BadRequestException('arquivo vazio');
  if (conteudo.length > TAMANHO_MAXIMO_ARQUIVO) {
    throw new PayloadTooLargeException('arquivo acima de 5 MB');
  }
  const tipo = detectarTipo(conteudo);
  if (!tipo) {
    throw new UnsupportedMediaTypeException('tipo de arquivo nao aceito');
  }
  return tipo;
}

@Injectable()
export class DocumentosService {
  constructor(
    @Inject(ARMAZENAMENTO_DOCUMENTO)
    private readonly armazenamento: ArmazenamentoDocumento,
  ) {}

  // Troca o arquivo de um documento da admissao. Roda na transacao de quem chama, que ja travou a
  // admissao. Grava o novo, aponta o documento para ele e apaga o anterior: tudo ou nada.
  async substituir(
    tx: Tx,
    escritorioId: string,
    admissaoId: string,
    tipo: string,
    conteudo: Buffer,
  ): Promise<void> {
    if (!TIPO_RE.test(tipo)) throw new NotFoundException('nao encontrado');
    const documento = await tx.documentoEnviado.findFirst({
      where: { admissaoId, escritorioId, tipo },
      select: { id: true, status: true, arquivoId: true },
    });
    if (!documento) throw new NotFoundException('nao encontrado');
    if (documento.status === 'APROVADO') {
      throw new ConflictException('documento ja aprovado');
    }
    const mime = conferirConteudo(conteudo);
    const arquivoId = await this.armazenamento.gravar(
      tx,
      escritorioId,
      conteudo,
    );
    const { count } = await tx.documentoEnviado.updateMany({
      where: { id: documento.id, escritorioId },
      // Reenvio zera a validade: quem confere de novo define a validade do arquivo novo.
      data: {
        status: 'ENVIADO',
        mime,
        tamanho: conteudo.length,
        arquivoId,
        enviadoEm: new Date(),
        validade: null,
      },
    });
    if (count !== 1) throw new NotFoundException('nao encontrado');
    if (documento.arquivoId) {
      await this.armazenamento.apagar(tx, escritorioId, documento.arquivoId);
    }
  }
}
