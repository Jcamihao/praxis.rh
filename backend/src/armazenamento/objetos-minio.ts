import { OnModuleInit } from '@nestjs/common';
import { Client } from 'minio';
import type { ConfigArmazenamentoMinio } from './config-armazenamento';
import type { ObjetoListado, RepositorioObjetos } from './repositorio-objetos';

// Subconjunto do cliente do pacote minio que o adaptador usa. Os testes injetam um falso.
export interface ItemListadoMinio {
  name: string;
  lastModified: Date;
}

export interface ClienteMinio {
  putObject(bucket: string, chave: string, dados: Buffer): Promise<unknown>;
  getObject(bucket: string, chave: string): Promise<AsyncIterable<Buffer>>;
  removeObject(bucket: string, chave: string): Promise<void>;
  listObjectsV2(
    bucket: string,
    prefixo: string,
    recursivo: boolean,
  ): AsyncIterable<ItemListadoMinio>;
  bucketExists(bucket: string): Promise<boolean>;
}

// Mensagens fixas: nunca trazem endpoint, chave nem o erro original do cliente.
const FALHA = {
  gravar: 'falha ao gravar objeto no armazenamento',
  ler: 'falha ao ler objeto no armazenamento',
  remover: 'falha ao remover objeto no armazenamento',
  listar: 'falha ao listar objetos no armazenamento',
  bucket: 'falha ao verificar o bucket do armazenamento (MINIO_BUCKET)',
};
// Codigos da API S3 que significam 'objeto nao existe': viram null. Qualquer outro e erro.
const CODIGOS_NAO_ENCONTRADO: readonly string[] = ['NoSuchKey', 'NotFound'];

// Unico arquivo que importa o pacote minio.
export class ObjetosMinio implements RepositorioObjetos, OnModuleInit {
  constructor(
    private readonly cliente: ClienteMinio,
    private readonly bucket: string,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!(await this.bucketExiste())) {
      throw new Error('MINIO_BUCKET aponta para bucket inexistente');
    }
  }

  async colocar(chave: string, dados: Buffer): Promise<void> {
    await this.executar(
      () => this.cliente.putObject(this.bucket, chave, dados),
      FALHA.gravar,
    );
  }

  async obter(chave: string): Promise<Buffer | null> {
    try {
      const fluxo = await this.cliente.getObject(this.bucket, chave);
      return await juntarPedacos(fluxo);
    } catch (erro) {
      if (ehNaoEncontrado(erro)) return null;
      throw new Error(FALHA.ler);
    }
  }

  async remover(chave: string): Promise<void> {
    await this.executar(
      () => this.cliente.removeObject(this.bucket, chave),
      FALHA.remover,
    );
  }

  async *listar(prefixo = ''): AsyncIterable<ObjetoListado> {
    try {
      const itens = this.cliente.listObjectsV2(this.bucket, prefixo, true);
      for await (const item of itens) {
        yield { chave: item.name, modificadoEm: item.lastModified };
      }
    } catch {
      throw new Error(FALHA.listar);
    }
  }

  private async bucketExiste(): Promise<boolean> {
    return this.executar(
      () => this.cliente.bucketExists(this.bucket),
      FALHA.bucket,
    );
  }

  private async executar<T>(
    operacao: () => Promise<T>,
    mensagem: string,
  ): Promise<T> {
    try {
      return await operacao();
    } catch {
      throw new Error(mensagem);
    }
  }
}

// Endereco invalido: o pacote minio cita o endpoint (com usuario e senha, se houver) no erro original.
// Por isso o erro original nao sobe: mensagem fixa, sem cause.
export function criarObjetosMinio(
  config: ConfigArmazenamentoMinio,
): ObjetosMinio {
  let cliente: Client;
  try {
    cliente = new Client({
      endPoint: config.endpoint,
      port: config.porta,
      useSSL: config.ssl,
      accessKey: config.acessoChave,
      secretKey: config.segredoChave,
    });
  } catch {
    throw new Error('MINIO_ENDPOINT invalida: confira host e porta');
  }
  return new ObjetosMinio(cliente, config.bucket);
}

async function juntarPedacos(fluxo: AsyncIterable<Buffer>): Promise<Buffer> {
  const pedacos: Buffer[] = [];
  for await (const pedaco of fluxo) {
    pedacos.push(pedaco);
  }
  return Buffer.concat(pedacos);
}

function ehNaoEncontrado(erro: unknown): boolean {
  return (
    typeof erro === 'object' &&
    erro !== null &&
    CODIGOS_NAO_ENCONTRADO.includes(String((erro as { code?: unknown }).code))
  );
}
