import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { janelaDaLicenca } from './estabilidade-maternidade';
import type { EstabilidadeRepositorio } from './estabilidade.repositorio';
import { AvisoPrevioRepositorio } from './aviso-previo.repositorio';
import { VinculosService } from './vinculos.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const PES = '11111111-2222-4333-8444-555555555555';
const EMP = '22222222-3333-4444-8555-666666666666';
const VIN = '33333333-4444-4555-8666-777777777777';
const EXC = '7a1b2c3d-4e5f-4061-8273-849506a7b8c9';
const MOTIVO_10 = '1234567890';
const MSG_ESTABILIDADE = 'vinculo em estabilidade de maternidade';
const MSG_MOTIVO = 'motivo da justa causa obrigatorio';

// Licenca 01/03 a 30/04 de 2026: janela inclusive ate 30/09/2026.
const JANELA = [janelaDaLicenca({ inicio: '2026-03-01', fim: '2026-04-30' })];

const EXISTENTE: Record<string, unknown> = {
  id: VIN,
  pessoaId: PES,
  empresaClienteId: EMP,
  cargo: 'Analista',
  dataAdmissao: new Date('2026-01-05T00:00:00Z'),
  dataDesligamento: null,
  admissaoId: null,
  area: 'Fiscal',
  gestorVinculoId: null,
};

function montar({ janelas = JANELA, atual = EXISTENTE } = {}) {
  const tx = {
    $queryRaw: jest.fn(() => []),
    vinculo: {
      // Primeira leitura = o vinculo; a checagem de outro ativo (reabrir) nao acha nenhum.
      findFirst: jest.fn().mockReturnValueOnce(atual).mockReturnValue(null),
      updateMany: jest.fn(() => ({ count: 1 })),
      findFirstOrThrow: jest.fn(() => atual),
    },
    vinculoAlteracao: {
      findFirst: jest.fn(() => null),
      create: jest.fn(({ data }: { data: { campo: string } }) => ({
        id: `alt-${data.campo}`,
        sequencia: BigInt(1),
        criadoEm: new Date('2026-12-09T12:00:00Z'),
        ...data,
      })),
    },
  };
  const estabilidade = {
    janelas: jest.fn(() => Promise.resolve(janelas)),
    gravarExcecao: jest.fn(() =>
      Promise.resolve({
        id: EXC,
        tipo: 'ESTABILIDADE_MATERNIDADE',
        janelaFim: '2026-09-30',
      }),
    ),
    listarExcecoes: jest.fn(() => Promise.resolve([])),
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  } as unknown as TenantPrismaService;
  const auditoria = { registrar: jest.fn(() => Promise.resolve(undefined)) };
  const avisos = {
    substituir: jest.fn(),
    remover: jest.fn(() => Promise.resolve(false)),
  };
  const servico = new VinculosService(
    tenant,
    auditoria,
    estabilidade as unknown as EstabilidadeRepositorio,
    avisos as unknown as AvisoPrevioRepositorio,
  );
  return { servico, tx, auditoria, estabilidade, avisos };
}

const desligar = (dataDesligamento: string | null, extra = {}) => ({
  dataDesligamento,
  ...extra,
});

async function erroDe(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('nao lancou');
}

describe('desligamento em estabilidade de maternidade', () => {
  it('fora da janela (um dia depois do fim) desliga sem excecao', async () => {
    const { servico, tx, estabilidade, auditoria } = montar();
    const r = await servico.atualizar(ESC, USR, VIN, desligar('2026-10-01'));
    expect(tx.vinculo.updateMany).toHaveBeenCalled();
    expect(estabilidade.gravarExcecao).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'EXCECAO',
      expect.anything(),
      expect.anything(),
    );
    expect(r).not.toHaveProperty('excecao');
  });

  it('no ultimo dia da estabilidade sem justa causa = 422 com estabilidadeAte', async () => {
    const { servico, tx } = montar();
    const erro = await erroDe(
      servico.atualizar(ESC, USR, VIN, desligar('2026-09-30')),
    );
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as UnprocessableEntityException).getResponse()).toEqual({
      statusCode: 422,
      message: MSG_ESTABILIDADE,
      estabilidadeAte: '2026-09-30',
    });
    expect(tx.vinculo.updateMany).not.toHaveBeenCalled();
  });

  it('no primeiro dia da licenca tambem bloqueia', async () => {
    const { servico } = montar();
    const erro = await erroDe(
      servico.atualizar(ESC, USR, VIN, desligar('2026-03-01')),
    );
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
  });

  it('um dia antes do inicio da licenca nao bloqueia', async () => {
    const { servico, tx } = montar();
    await servico.atualizar(ESC, USR, VIN, desligar('2026-02-28'));
    expect(tx.vinculo.updateMany).toHaveBeenCalled();
  });

  it('limpar dataDesligamento (reabrir) nunca e bloqueado', async () => {
    const { servico, tx, estabilidade } = montar({
      atual: {
        ...EXISTENTE,
        dataDesligamento: new Date('2026-05-10T00:00:00Z'),
      },
    });
    await servico.atualizar(ESC, USR, VIN, desligar(null));
    expect(tx.vinculo.updateMany).toHaveBeenCalled();
    expect(estabilidade.janelas).not.toHaveBeenCalled();
  });

  it('mudar a data de um desligamento ja existente dentro da janela tambem bloqueia', async () => {
    const { servico } = montar({
      atual: {
        ...EXISTENTE,
        dataDesligamento: new Date('2026-10-15T00:00:00Z'),
      },
    });
    const erro = await erroDe(
      servico.atualizar(ESC, USR, VIN, desligar('2026-05-10')),
    );
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
  });

  it('repetir a mesma data ja gravada nao reavalia a estabilidade', async () => {
    const { servico, estabilidade } = montar({
      atual: {
        ...EXISTENTE,
        dataDesligamento: new Date('2026-05-10T00:00:00Z'),
      },
    });
    await servico.atualizar(ESC, USR, VIN, desligar('2026-05-10'));
    expect(estabilidade.janelas).not.toHaveBeenCalled();
  });

  it('cargo mais desligamento dentro da janela = 422 e nada e gravado', async () => {
    const { servico, tx } = montar();
    await erroDe(
      servico.atualizar(
        ESC,
        USR,
        VIN,
        desligar('2026-09-30', { cargo: 'Gerente' }),
      ),
    );
    expect(tx.vinculo.updateMany).not.toHaveBeenCalled();
    expect(tx.vinculoAlteracao.create).not.toHaveBeenCalled();
  });

  it('cargo sozinho dentro da janela nao bloqueia', async () => {
    const { servico, tx } = montar();
    await servico.atualizar(ESC, USR, VIN, { cargo: 'Gerente' });
    expect(tx.vinculo.updateMany).toHaveBeenCalled();
  });

  it('duas janelas de licenca: data em qualquer uma bloqueia', async () => {
    const { servico } = montar({
      janelas: [
        ...JANELA,
        janelaDaLicenca({ inicio: '2026-06-01', fim: '2026-07-31' }),
      ],
    });
    const erro = await erroDe(
      servico.atualizar(ESC, USR, VIN, desligar('2026-12-31')),
    );
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
  });
});

describe('bypass por justa causa', () => {
  it('justa causa com motivo de 10 caracteres grava a excecao e audita EXCECAO', async () => {
    const { servico, estabilidade, auditoria } = montar();
    const r = await servico.atualizar(
      ESC,
      USR,
      VIN,
      desligar('2026-09-15', { justaCausa: true, motivoJustaCausa: MOTIVO_10 }),
    );
    expect(estabilidade.gravarExcecao).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        escritorioId: ESC,
        vinculoId: VIN,
        criadoPorId: USR,
        dataDesligamento: '2026-09-15',
        janelaFim: '2026-09-30',
        motivo: MOTIVO_10,
      }),
    );
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      { escritorioId: ESC, usuarioId: USR },
      'EXCECAO',
      'Vinculo',
      VIN,
    );
    expect(r.excecao).toEqual({
      id: EXC,
      tipo: 'ESTABILIDADE_MATERNIDADE',
      janelaFim: '2026-09-30',
    });
  });

  it('a auditoria da excecao nao carrega o motivo', async () => {
    const { servico, auditoria } = montar();
    await servico.atualizar(
      ESC,
      USR,
      VIN,
      desligar('2026-09-15', {
        justaCausa: true,
        motivoJustaCausa: 'motivo longo aqui',
      }),
    );
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain(
      'motivo longo aqui',
    );
  });

  it('motivo com espacos nas pontas conta sem eles', async () => {
    const { servico, estabilidade } = montar();
    await servico.atualizar(
      ESC,
      USR,
      VIN,
      desligar('2026-09-15', {
        justaCausa: true,
        motivoJustaCausa: '   1234567890  ',
      }),
    );
    expect(estabilidade.gravarExcecao).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ motivo: '1234567890' }),
    );
  });

  it.each([
    ['9 caracteres', '123456789'],
    ['so espacos', '          '],
    ['501 caracteres', 'a'.repeat(501)],
  ])(
    'motivo invalido (%s) dentro da janela = 422 de motivo',
    async (_n, motivo) => {
      const { servico, tx, estabilidade } = montar();
      const erro = await erroDe(
        servico.atualizar(
          ESC,
          USR,
          VIN,
          desligar('2026-09-15', {
            justaCausa: true,
            motivoJustaCausa: motivo,
          }),
        ),
      );
      expect(erro).toBeInstanceOf(UnprocessableEntityException);
      expect((erro as UnprocessableEntityException).message).toBe(MSG_MOTIVO);
      expect(tx.vinculo.updateMany).not.toHaveBeenCalled();
      expect(estabilidade.gravarExcecao).not.toHaveBeenCalled();
    },
  );

  it('500 caracteres e aceito', async () => {
    const { servico, estabilidade } = montar();
    await servico.atualizar(
      ESC,
      USR,
      VIN,
      desligar('2026-09-15', {
        justaCausa: true,
        motivoJustaCausa: 'a'.repeat(500),
      }),
    );
    expect(estabilidade.gravarExcecao).toHaveBeenCalled();
  });

  it('justa causa sem motivo dentro da janela = 422 de motivo', async () => {
    const { servico } = montar();
    const erro = await erroDe(
      servico.atualizar(
        ESC,
        USR,
        VIN,
        desligar('2026-09-15', { justaCausa: true }),
      ),
    );
    expect((erro as UnprocessableEntityException).message).toBe(MSG_MOTIVO);
  });

  it('justaCausa false dentro da janela = 422 de estabilidade', async () => {
    const { servico } = montar();
    const erro = await erroDe(
      servico.atualizar(
        ESC,
        USR,
        VIN,
        desligar('2026-09-15', { justaCausa: false }),
      ),
    );
    expect((erro as UnprocessableEntityException).message).toBe(
      MSG_ESTABILIDADE,
    );
  });

  it('motivo sem justaCausa = 400, mesmo fora da janela', async () => {
    const { servico } = montar();
    const erro = await erroDe(
      servico.atualizar(
        ESC,
        USR,
        VIN,
        desligar('2026-10-05', { motivoJustaCausa: MOTIVO_10 }),
      ),
    );
    expect(erro).toBeInstanceOf(BadRequestException);
  });

  it('justaCausa true fora da janela e ignorado: nada gravado', async () => {
    const { servico, estabilidade, auditoria } = montar();
    const r = await servico.atualizar(
      ESC,
      USR,
      VIN,
      desligar('2026-10-05', { justaCausa: true }),
    );
    expect(estabilidade.gravarExcecao).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'EXCECAO',
      expect.anything(),
      expect.anything(),
    );
    expect(r).not.toHaveProperty('excecao');
  });

  it('falha ao gravar a excecao propaga (a transacao desfaz o desligamento)', async () => {
    const { servico, estabilidade } = montar();
    estabilidade.gravarExcecao.mockRejectedValueOnce(
      new Error('falha injetada'),
    );
    await expect(
      servico.atualizar(
        ESC,
        USR,
        VIN,
        desligar('2026-09-15', {
          justaCausa: true,
          motivoJustaCausa: MOTIVO_10,
        }),
      ),
    ).rejects.toThrow('falha injetada');
  });
});
