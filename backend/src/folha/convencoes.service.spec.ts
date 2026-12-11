import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConvencoesService } from './convencoes.service';

type Reg = Record<string, unknown>;
const reg = (v: unknown): Reg => v as Reg;
const arg0 = (m: jest.Mock<[Reg], Promise<unknown>>): Reg =>
  m.mock.calls[0][0] as Reg;
type Mock = jest.Mock<[Reg], Promise<unknown>>;
const mock = (): Mock => jest.fn() as Mock;

function txFalso(): {
  empresaCliente: { findFirst: Mock };
  convencaoFolha: {
    findFirst: Mock;
    findMany: Mock;
    create: Mock;
    update: Mock;
  };
  mestreFolha: { findFirst: Mock };
} {
  const tx = {
    empresaCliente: { findFirst: mock() },
    convencaoFolha: {
      findFirst: mock(),
      findMany: mock(),
      create: mock(),
      update: mock(),
    },
    mestreFolha: { findFirst: mock() },
  };
  tx.empresaCliente.findFirst.mockResolvedValue({ id: 'emp-1' });
  tx.convencaoFolha.findFirst.mockResolvedValue(null);
  tx.convencaoFolha.findMany.mockResolvedValue([]);
  tx.convencaoFolha.create.mockImplementation((a) =>
    Promise.resolve(reg(a.data)),
  );
  tx.convencaoFolha.update.mockImplementation((a) =>
    Promise.resolve({ id: reg(a.where).id, ...reg(a.data) }),
  );
  return tx;
}

const CONVENCAO = (overrides: Reg = {}): Reg => ({
  id: 'conv-1',
  escritorioId: 'esc-1',
  empresaClienteId: 'emp-1',
  nome: 'CCT 2026',
  de: new Date('2026-01-01'),
  ate: null,
  parametros: { adicionalHe50Bps: 6000 },
  arquivoId: null,
  ...overrides,
});

function criarServico(tx: ReturnType<typeof txFalso>) {
  const auditoria = {
    registrar: jest.fn((): Promise<void> => Promise.resolve()),
  };
  const tenant = {
    run: jest.fn(
      (_esc: string, fn: (t: unknown) => Promise<unknown>): Promise<unknown> =>
        fn(tx),
    ),
  };
  const service = new ConvencoesService(tenant as never, auditoria);
  return { service, auditoria };
}

const CRIAR = {
  empresaClienteId: 'emp-1',
  nome: 'CCT 2026',
  de: '2026-01-01',
  parametros: { adicionalHe50Bps: 6000 },
};

describe('ConvencoesService', () => {
  describe('criar', () => {
    it('empresa que nao existe no escritorio: 404', async () => {
      const tx = txFalso();
      tx.empresaCliente.findFirst.mockResolvedValue(null);
      const { service } = criarServico(tx);
      await expect(service.criar('esc-1', 'usr-1', CRIAR)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('parametro desconhecido no Json: 422 antes de gravar', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      await expect(
        service.criar('esc-1', 'usr-1', {
          ...CRIAR,
          parametros: { adicionalHe50Bps: 6000, bonusLivre: 1 },
        }),
      ).rejects.toThrow('parametros da convencao invalidos');
      expect(tx.convencaoFolha.create).not.toHaveBeenCalled();
    });

    it('periodo invertido: 422', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      await expect(
        service.criar('esc-1', 'usr-1', {
          ...CRIAR,
          de: '2026-05-01',
          ate: '2026-01-01',
        }),
      ).rejects.toThrow('periodo invalido');
    });

    it('sobreposicao de periodo na mesma empresa: 422', async () => {
      const tx = txFalso();
      tx.convencaoFolha.findFirst.mockResolvedValue(CONVENCAO());
      const { service } = criarServico(tx);
      await expect(service.criar('esc-1', 'usr-1', CRIAR)).rejects.toThrow(
        'convencoes com periodo sobreposto',
      );
      expect(tx.convencaoFolha.create).not.toHaveBeenCalled();
    });

    it('gravada com datas civis, auditoria CRIOU e parametros validados de volta', async () => {
      const tx = txFalso();
      const { service, auditoria } = criarServico(tx);
      const saida = await service.criar('esc-1', 'usr-1', CRIAR);
      const criada = arg0(tx.convencaoFolha.create).data;
      expect(criada.de).toEqual(new Date('2026-01-01'));
      expect(criada.parametros).toEqual({ adicionalHe50Bps: 6000 });
      expect(auditoria.registrar).toHaveBeenCalledWith(
        tx,
        { escritorioId: 'esc-1', usuarioId: 'usr-1' },
        'CRIOU',
        'ConvencaoFolha',
        expect.any(String),
      );
      expect(saida).toMatchObject({
        nome: 'CCT 2026',
        de: '2026-01-01',
        ate: null,
        parametros: { adicionalHe50Bps: 6000 },
        empresaClienteId: 'emp-1',
      });
    });
  });

  describe('obter/atualizar', () => {
    it('convencao inexistente: 404 no GET e no PUT', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      await expect(service.obter('esc-1', 'usr-1', 'conv-x')).rejects.toThrow(
        'convencao nao encontrada',
      );
      await expect(
        service.atualizar('esc-1', 'usr-1', 'conv-x', CRIAR),
      ).rejects.toThrow(NotFoundException);
    });

    it('GET audita LEU', async () => {
      const tx = txFalso();
      tx.convencaoFolha.findFirst.mockResolvedValue(CONVENCAO());
      const { service, auditoria } = criarServico(tx);
      const saida = await service.obter('esc-1', 'usr-1', 'conv-1');
      expect(saida.de).toBe('2026-01-01');
      expect(auditoria.registrar).toHaveBeenCalledWith(
        tx,
        expect.anything(),
        'LEU',
        'ConvencaoFolha',
        'conv-1',
      );
    });

    it('PUT revalida parametros e o proprio periodo (sobreposicao ignora a propria linha)', async () => {
      const tx = txFalso();
      tx.convencaoFolha.findFirst
        .mockResolvedValueOnce(CONVENCAO()) // existencia
        .mockResolvedValueOnce(null); // sem sobreposicao (excluindo a si mesma)
      const { service, auditoria } = criarServico(tx);
      await service.atualizar('esc-1', 'usr-1', 'conv-1', {
        nome: 'CCT 2026 rev1',
        de: '2026-01-01',
        parametros: { pisoSalarialCentavos: 170000 },
      });
      // a busca de sobreposicao rodou excluindo a propria linha:
      const chamadaSobreposicao = tx.convencaoFolha.findFirst.mock
        .calls[1][0] as Reg;
      expect(reg(chamadaSobreposicao.where).id).toEqual({ not: 'conv-1' });
      expect(arg0(tx.convencaoFolha.update).data.parametros).toEqual({
        pisoSalarialCentavos: 170000,
      });
      expect(auditoria.registrar).toHaveBeenCalledWith(
        tx,
        expect.anything(),
        'ALTEROU',
        'ConvencaoFolha',
        'conv-1',
      );
    });
  });

  describe('resolver (porta do motor)', () => {
    const COMP = { ano: 2026, mes: 7 };

    it('mestre que nao existe: 404', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      await expect(
        service.resolver(tx, 'esc-1', 'mestre-x', COMP),
      ).rejects.toThrow(NotFoundException);
    });

    it('sem convenio explicita e nenhuma da empresa na competencia: null', async () => {
      const tx = txFalso();
      tx.mestreFolha.findFirst.mockResolvedValue({
        convencaoFolhaId: null,
        vinculo: { empresaClienteId: 'emp-1' },
      });
      const { service } = criarServico(tx);
      await expect(
        service.resolver(tx, 'esc-1', 'mestre-1', COMP),
      ).resolves.toBeNull();
      // a busca filtra por empresa + sobreposicao com a competencia:
      const where = arg0(tx.convencaoFolha.findMany).where;
      expect(where.empresaClienteId).toBe('emp-1');
      expect(where.OR).toEqual([
        {
          de: { lte: new Date(Date.UTC(2026, 6, 31)) },
          OR: [{ ate: null }, { ate: { gte: new Date(Date.UTC(2026, 6, 1)) } }],
        },
      ]);
    });

    it('uma candidata da empresa: snapshot com datas civis', async () => {
      const tx = txFalso();
      tx.mestreFolha.findFirst.mockResolvedValue({
        convencaoFolhaId: null,
        vinculo: { empresaClienteId: 'emp-1' },
      });
      tx.convencaoFolha.findMany.mockResolvedValue([CONVENCAO()]);
      const { service } = criarServico(tx);
      await expect(
        service.resolver(tx, 'esc-1', 'mestre-1', COMP),
      ).resolves.toEqual({
        id: 'conv-1',
        nome: 'CCT 2026',
        de: '2026-01-01',
        ate: null,
        parametros: { adicionalHe50Bps: 6000 },
      });
    });

    it('duas candidatas (sobreposicao que passou): fail-closed, 422', async () => {
      const tx = txFalso();
      tx.mestreFolha.findFirst.mockResolvedValue({
        convencaoFolhaId: null,
        vinculo: { empresaClienteId: 'emp-1' },
      });
      tx.convencaoFolha.findMany.mockResolvedValue([
        CONVENCAO(),
        CONVENCAO({ id: 'conv-2', nome: 'CT outra' }),
      ]);
      const { service } = criarServico(tx);
      await expect(
        service.resolver(tx, 'esc-1', 'mestre-1', COMP),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('convencao explicita do mestre fora da competencia: 422 (lote bloqueado)', async () => {
      const tx = txFalso();
      tx.mestreFolha.findFirst.mockResolvedValue({
        convencaoFolhaId: 'conv-1',
        vinculo: { empresaClienteId: 'emp-1' },
      });
      tx.convencaoFolha.findMany.mockResolvedValue([
        CONVENCAO({ de: new Date('2027-01-01'), ate: new Date('2027-12-31') }),
      ]);
      const { service } = criarServico(tx);
      await expect(
        service.resolver(tx, 'esc-1', 'mestre-1', COMP),
      ).rejects.toThrow('convencao do mestre fora da competencia');
    });

    it('Json com chave estranha nunca chega ao motor: 422 na saida', async () => {
      const tx = txFalso();
      tx.mestreFolha.findFirst.mockResolvedValue({
        convencaoFolhaId: 'conv-1',
        vinculo: { empresaClienteId: 'emp-1' },
      });
      tx.convencaoFolha.findMany.mockResolvedValue([
        CONVENCAO({ parametros: { bonusLivre: 1 } }),
      ]);
      const { service } = criarServico(tx);
      await expect(
        service.resolver(tx, 'esc-1', 'mestre-1', COMP),
      ).rejects.toThrow('parametros da convencao invalidos');
    });
  });
});
