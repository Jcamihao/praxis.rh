import { Inject, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ArmazenamentoMinio } from './armazenamento-minio';
import { ArmazenamentoPostgres } from './armazenamento-postgres';
import {
  ARMAZENAMENTO_DOCUMENTO,
  ArmazenamentoDocumento,
} from './armazenamento-documento';
import { ArmazenamentoModule } from './armazenamento.module';
import { ObjetosMinio } from './objetos-minio';
import { REPOSITORIO_OBJETOS, RepositorioObjetos } from './repositorio-objetos';

// Chave de teste sem entrar na lista de segredos conhecidos (nao precisa de permissao de teste).
const CHAVE =
  '9a3f51c07e2b48d6a1f0e93c5b7d2a846c1e0f9d3b5a7c28e4f16d0b9a3c5e72';

const VARIAVEIS_MINIO = {
  MINIO_ENDPOINT: 'minio.interno',
  MINIO_PORT: '9000',
  MINIO_ACCESS_KEY: 'acesso-de-teste',
  MINIO_SECRET_KEY: 'segredo-de-teste',
  MINIO_BUCKET: 'praxis-documentos',
  MINIO_USE_SSL: 'false',
};

// Limpa so as variaveis de armazenamento: o resto do ambiente do processo nao e tocado.
function limparEnvArmazenamento(): void {
  for (const nome of Object.keys(process.env)) {
    if (nome.startsWith('MINIO_') || nome === 'PRAXIS_RH_ARMAZENAMENTO') {
      delete process.env[nome];
    }
  }
}

async function compilarModulo() {
  return Test.createTestingModule({
    imports: [ArmazenamentoModule.register()],
  }).compile();
}

class ConsumidorDeArmazenamento {
  constructor(
    @Inject(ARMAZENAMENTO_DOCUMENTO)
    readonly armazenamento: ArmazenamentoDocumento,
  ) {}
}

@Module({ providers: [ConsumidorDeArmazenamento] })
class ConsumidorModule {}

describe('ArmazenamentoModule (seleção por ambiente)', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });
  beforeEach(limparEnvArmazenamento);
  afterEach(() => {
    limparEnvArmazenamento();
    jest.restoreAllMocks();
  });

  it('sem PRAXIS_RH_ARMAZENAMENTO usa Postgres e não cria repositório de objetos', async () => {
    const ref = await compilarModulo();
    expect(ref.get(ARMAZENAMENTO_DOCUMENTO, { strict: false })).toBeInstanceOf(
      ArmazenamentoPostgres,
    );
    expect(() =>
      ref.get<RepositorioObjetos>(REPOSITORIO_OBJETOS, { strict: false }),
    ).toThrow();
  });

  it('modo minio entrega ArmazenamentoMinio sobre ObjetosMinio', async () => {
    process.env.PRAXIS_RH_ARMAZENAMENTO = 'minio';
    Object.assign(process.env, VARIAVEIS_MINIO);
    jest.spyOn(ObjetosMinio.prototype, 'onModuleInit').mockResolvedValue();
    const ref = await compilarModulo();
    expect(ref.get(ARMAZENAMENTO_DOCUMENTO, { strict: false })).toBeInstanceOf(
      ArmazenamentoMinio,
    );
    expect(ref.get(REPOSITORIO_OBJETOS, { strict: false })).toBeInstanceOf(
      ObjetosMinio,
    );
  });

  it('modo minio roda o onModuleInit do adaptador no boot (bucket checado)', async () => {
    process.env.PRAXIS_RH_ARMAZENAMENTO = 'minio';
    Object.assign(process.env, VARIAVEIS_MINIO);
    const onInit = jest
      .spyOn(ObjetosMinio.prototype, 'onModuleInit')
      .mockResolvedValue();
    const ref = await compilarModulo();
    await ref.init();
    expect(onInit).toHaveBeenCalledTimes(1);
  });

  it('modo minio com bucket inexistente faz o boot falhar com a mensagem do adaptador', async () => {
    process.env.PRAXIS_RH_ARMAZENAMENTO = 'minio';
    Object.assign(process.env, VARIAVEIS_MINIO);
    jest
      .spyOn(ObjetosMinio.prototype, 'onModuleInit')
      .mockRejectedValue(
        new Error('MINIO_BUCKET aponta para bucket inexistente'),
      );
    const ref = await compilarModulo();
    await expect(ref.init()).rejects.toThrow(/MINIO_BUCKET/);
  });

  it('modo minio sem variável falha na compilação citando só o nome', async () => {
    process.env.PRAXIS_RH_ARMAZENAMENTO = 'minio';
    Object.assign(process.env, VARIAVEIS_MINIO);
    delete process.env.MINIO_BUCKET;
    await expect(compilarModulo()).rejects.toThrow(/MINIO_BUCKET/);
  });

  it('modo minio com endpoint invalido derruba a compilacao com mensagem sem o valor', async () => {
    process.env.PRAXIS_RH_ARMAZENAMENTO = 'minio';
    Object.assign(process.env, VARIAVEIS_MINIO, {
      MINIO_ENDPOINT: 'http://usuario:segredo@host',
    });
    const erro = await compilarModulo().then(
      () => null,
      (e: Error) => e,
    );
    expect(erro?.message).toBe('MINIO_ENDPOINT invalida: confira host e porta');
    expect(erro?.message).not.toContain('usuario');
    expect(erro?.message).not.toContain('segredo');
  });

  it('módulo global: consumidor que não importa o armazenamento recebe o mesmo adaptador, com um só onModuleInit', async () => {
    process.env.PRAXIS_RH_ARMAZENAMENTO = 'minio';
    Object.assign(process.env, VARIAVEIS_MINIO);
    const onInit = jest
      .spyOn(ObjetosMinio.prototype, 'onModuleInit')
      .mockResolvedValue();
    const ref = await Test.createTestingModule({
      imports: [ArmazenamentoModule.register(), ConsumidorModule],
    }).compile();
    await ref.init();
    expect(onInit).toHaveBeenCalledTimes(1);
    expect(
      ref.get(ConsumidorDeArmazenamento, { strict: false }).armazenamento,
    ).toBeInstanceOf(ArmazenamentoMinio);
  });
});
