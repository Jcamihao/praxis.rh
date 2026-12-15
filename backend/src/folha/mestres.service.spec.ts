import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { aadDe } from '../criptografia/criptografia.service';
import { MestresService } from './mestres.service';

// Mocks com argumento tipado (padrao ausencias.service.spec): os linters de tipo só reclamam
// de `any`; com (arg: Reg) => ... o acesso a mock.calls sai tipado.
type Reg = Record<string, unknown>;
const reg = (v: unknown): Reg => v as Reg;
const arg0 = (m: jest.Mock<[Reg], Promise<unknown>>): Reg =>
  m.mock.calls[0][0] as Reg;

// Cripto falsa com registro: permite afirmar AAD e round-trip sem crypto real.
function criptoFalsa() {
  const cifras = new Map<string, { texto: string; aad: string }>();
  let seq = 0;
  return {
    cifras,
    cifrar(_escritorioId: string, texto: string, aad: string): string {
      const valor = `v1.${seq++}`;
      cifras.set(valor, { texto, aad });
      return valor;
    },
    decifrar(_escritorioId: string, valor: string, aad: string): string {
      const cifra = cifras.get(valor);
      if (!cifra || cifra.aad !== aad)
        throw new Error('aad ou cifra invalidos');
      return cifra.texto;
    },
  };
}

type Mock = jest.Mock<[Reg], Promise<unknown>>;
// jest.fn() vem any; ancoramos no tipo do teste (padrao dos specs do repo).
const mock = (): Mock => jest.fn() as Mock;
type FalsoTx = {
  $queryRaw: jest.Mock<Promise<unknown>, [TemplateStringsArray, ...string[]]>;
  vinculo: { findFirst: Mock };
  admissao: { findFirst: Mock };
  empresaCliente: { findFirst: Mock };
  mestreFolha: { findUnique: Mock; upsert: Mock; findUniqueOrThrow: Mock };
  salarioVigencia: { findFirst: Mock; update: Mock; create: Mock };
  dependenteFolha: {
    findMany: Mock;
    update: Mock;
    create: Mock;
    updateMany: Mock;
  };
  convencaoFolha: { findFirst: Mock };
};

function linhaMestre(overrides: Reg = {}): Reg {
  return {
    id: 'mestre-1',
    vinculoId: 'vinc-1',
    cbo: '415105',
    sindicato: null,
    minutosMensais: 13200,
    adicionalHe50Bps: 5000,
    adicionalHe100Bps: 10000,
    adicionalNoturnoBps: 2000,
    horaNoturnaMinutos: 53,
    noturnoDas: '22:00',
    noturnoAte: '05:00',
    limiteHeMensalMinutos: null,
    insalubridadeBps: null,
    periculosidadeBps: null,
    pencao: null,
    dadosBancarios: null,
    convencaoFolhaId: null,
    vtValorCentavos: null,
    beneficioValorCentavos: null,
    salarios: [],
    dependentes: [],
    ...overrides,
  };
}

function txFalso(): FalsoTx {
  const tx: FalsoTx = {
    $queryRaw: mock(),
    vinculo: { findFirst: mock() },
    admissao: { findFirst: mock() },
    empresaCliente: { findFirst: mock() },
    mestreFolha: {
      findUnique: mock(),
      upsert: mock(),
      findUniqueOrThrow: mock(),
    },
    salarioVigencia: {
      findFirst: mock(),
      update: mock(),
      create: mock(),
    },
    dependenteFolha: {
      findMany: mock(),
      update: mock(),
      create: mock(),
      updateMany: mock(),
    },
    convencaoFolha: { findFirst: mock() },
  };
  tx.$queryRaw.mockResolvedValue([
    {
      dataAdmissao: new Date('2026-01-10'),
      empresaClienteId: 'emp-1',
    },
  ]);
  tx.mestreFolha.findUnique.mockResolvedValue(null);
  tx.mestreFolha.upsert.mockImplementation((a) =>
    Promise.resolve(reg(a.create)),
  );
  tx.mestreFolha.findUniqueOrThrow.mockImplementation((a) =>
    Promise.resolve(linhaMestre({ id: reg(a.where).id })),
  );
  tx.salarioVigencia.findFirst.mockResolvedValue(null);
  tx.salarioVigencia.update.mockResolvedValue(null);
  tx.salarioVigencia.create.mockResolvedValue(null);
  tx.dependenteFolha.findMany.mockResolvedValue([]);
  tx.dependenteFolha.update.mockResolvedValue(null);
  tx.dependenteFolha.create.mockResolvedValue(null);
  tx.dependenteFolha.updateMany.mockResolvedValue({ count: 0 });
  tx.convencaoFolha.findFirst.mockResolvedValue(null);
  // So o gerador da admissao (16b) le estes tres; os testes de gravar nao dependem deles.
  tx.vinculo.findFirst.mockResolvedValue({
    pessoaId: 'pes-1',
    empresaClienteId: 'emp-1',
    dataAdmissao: new Date('2026-01-10'),
  });
  tx.admissao.findFirst.mockResolvedValue(null);
  tx.empresaCliente.findFirst.mockResolvedValue(null);
  return tx;
}

// Fake do repositorio de folha do candidato (16b): o service so chama ler() para o prefill.
type FolhaFalsa = { ler: jest.Mock<[Reg, string, string], Promise<unknown>> };
const FOLHA_VAZIA: Reg = {
  pis: null,
  banco: null,
  dependentes: null,
  escolaridade: null,
};
const folhaFalsa = (dados: Reg = FOLHA_VAZIA): FolhaFalsa => ({
  ler: jest.fn((): Promise<unknown> => Promise.resolve(dados)),
});

function criarServico(tx: FalsoTx, folhaCandidatos?: FolhaFalsa) {
  const cripto = criptoFalsa();
  const auditoria = {
    registrar: jest.fn((): Promise<void> => Promise.resolve()),
  };
  const tenant = {
    run: jest.fn(
      (_esc: string, fn: (t: unknown) => Promise<unknown>): Promise<unknown> =>
        fn(tx),
    ),
  };
  const service = new MestresService(
    tenant as never,
    auditoria,
    cripto as never,
    () => new Date('2026-12-07T12:00:00Z'),
    (folhaCandidatos ?? folhaFalsa()) as never,
  );
  return { service, cripto, auditoria };
}

const BASE = { cbo: '415105' };

describe('MestresService', () => {
  describe('gravar', () => {
    it('primeira gravação cria o mestre com quem criou e audita CRIOU', async () => {
      const tx = txFalso();
      const { service, auditoria } = criarServico(tx);
      const saida = await service.gravar('esc-1', 'usr-1', 'vinc-1', BASE);
      expect(tx.mestreFolha.upsert).toHaveBeenCalledTimes(1);
      const chamada = arg0(tx.mestreFolha.upsert);
      const criado = reg(chamada.create);
      expect(criado.escritorioId).toBe('esc-1');
      expect(criado.vinculoId).toBe('vinc-1');
      expect(criado.criadoPorId).toBe('usr-1');
      expect(saida.cbo).toBe('415105');
      expect(auditoria.registrar).toHaveBeenCalledWith(
        tx,
        { escritorioId: 'esc-1', usuarioId: 'usr-1' },
        'CRIOU',
        'MestreFolha',
        expect.any(String),
      );
    });

    it('regravação audita ALTEROU e o update não toca em chave nem criador', async () => {
      const tx = txFalso();
      tx.mestreFolha.findUnique.mockResolvedValue({ id: 'mestre-velho' });
      const { service, auditoria } = criarServico(tx);
      await service.gravar('esc-1', 'usr-1', 'vinc-1', {
        ...BASE,
        sindicato: 'SindEmpr',
      });
      expect(auditoria.registrar).toHaveBeenCalledWith(
        tx,
        expect.anything(),
        'ALTEROU',
        'MestreFolha',
        'mestre-velho',
      );
      const atualizado = reg(arg0(tx.mestreFolha.upsert).update);
      expect(atualizado.escritorioId).toBeUndefined();
      expect(atualizado.vinculoId).toBeUndefined();
      expect(atualizado.criadoPorId).toBeUndefined();
    });

    it('convencao do mestre: so vale se existir e for da empresa do vinculo; null limpa', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      // convenio inexistente (ou de outra empresa — a query filtra os dois): 422, nada gravado.
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-1', {
          ...BASE,
          convencaoFolhaId: '00000000-0000-4000-8000-000000000000',
        }),
      ).rejects.toThrow('convencao invalida');
      expect(tx.mestreFolha.upsert).not.toHaveBeenCalled();
      // a query amarra empresa do vinculo + escritorio:
      const where = arg0(tx.convencaoFolha.findFirst).where;
      expect(where).toMatchObject({
        escritorioId: 'esc-1',
        empresaClienteId: 'emp-1',
      });

      // convenio valido: entra no create; null depois limpa.
      tx.convencaoFolha.findFirst.mockResolvedValue({ id: 'conv-1' });
      await service.gravar('esc-1', 'usr-1', 'vinc-1', {
        ...BASE,
        convencaoFolhaId: '00000000-0000-4000-8000-000000000000',
      });
      expect(reg(arg0(tx.mestreFolha.upsert).create).convencaoFolhaId).toBe(
        '00000000-0000-4000-8000-000000000000',
      );
      tx.mestreFolha.upsert.mockClear();
      await service.gravar('esc-1', 'usr-1', 'vinc-1', {
        ...BASE,
        convencaoFolhaId: null,
        vtValorCentavos: null,
        beneficioValorCentavos: null,
      });
      expect(arg0(tx.mestreFolha.upsert).update.convencaoFolhaId).toBeNull();
    });

    it('vínculo inexistente é 404 sem gravar nada', async () => {
      const tx = txFalso();
      tx.$queryRaw.mockResolvedValue([]);
      const { service } = criarServico(tx);
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-x', BASE),
      ).rejects.toThrow(NotFoundException);
      expect(tx.mestreFolha.upsert).not.toHaveBeenCalled();
    });

    it('penção: tipo precisa bater com o valor; ausente não toca; null limpa', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-1', {
          ...BASE,
          pencao: { tipo: 'PERCENTUAL', valorCentavos: 50000 } as never,
        }),
      ).rejects.toThrow('pencao invalida');
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-1', {
          ...BASE,
          pencao: { tipo: 'FIXO', percentualBps: 1000 } as never,
        }),
      ).rejects.toThrow('pencao invalida');

      tx.mestreFolha.upsert.mockClear();
      await service.gravar('esc-1', 'usr-1', 'vinc-1', { ...BASE });
      expect('pencao' in reg(arg0(tx.mestreFolha.upsert).update)).toBe(false);

      tx.mestreFolha.upsert.mockClear();
      await service.gravar('esc-1', 'usr-1', 'vinc-1', {
        ...BASE,
        pencao: null,
      });
      expect(reg(arg0(tx.mestreFolha.upsert).update).pencao).toBeNull();
    });

    it('penção e dados bancários viajam cifrados com AAD da linha', async () => {
      const tx = txFalso();
      const { service, cripto } = criarServico(tx);
      await service.gravar('esc-1', 'usr-1', 'vinc-1', {
        ...BASE,
        pencao: { tipo: 'PERCENTUAL', percentualBps: 1000 },
        dadosBancarios: { banco: '001', agencia: '1234', conta: '56789-0' },
      });
      const chamada = arg0(tx.mestreFolha.upsert);
      const mestreId = reg(chamada.create).id as string;
      const pencao = cripto.cifras.get(reg(chamada.update).pencao as string)!;
      expect(pencao.texto).toBe('{"tipo":"PERCENTUAL","percentualBps":1000}');
      expect(pencao.aad).toBe(
        aadDe('MestreFolha', 'pencao', mestreId, 'esc-1'),
      );
      const banco = cripto.cifras.get(
        reg(chamada.update).dadosBancarios as string,
      )!;
      expect(banco.texto).toContain('56789-0');
      expect(banco.aad).toBe(
        aadDe('MestreFolha', 'dadosBancarios', mestreId, 'esc-1'),
      );
    });
  });

  describe('salário por vigência', () => {
    const salario = { valorCentavos: 500000, desde: '2026-08-01' };

    it('desde antes da admissão é rejeitado', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-1', {
          ...BASE,
          salario: { valorCentavos: 500000, desde: '2025-12-01' },
        }),
      ).rejects.toThrow('salario desde anterior a admissao');
    });

    it('vigência nova fecha a aberta no dia anterior e cria linha cifrada', async () => {
      const tx = txFalso();
      tx.salarioVigencia.findFirst
        .mockResolvedValueOnce(null) // busca por mesmo desde
        .mockResolvedValueOnce({
          id: 'sv-aberta',
          desde: new Date('2026-03-01'),
        }); // aberta
      const { service, cripto } = criarServico(tx);
      await service.gravar('esc-1', 'usr-1', 'vinc-1', { ...BASE, salario });
      expect(tx.salarioVigencia.update).toHaveBeenCalledWith({
        where: { id: 'sv-aberta' },
        data: { ate: new Date('2026-07-31') },
      });
      const criada = reg(arg0(tx.salarioVigencia.create).data);
      expect(criada.desde).toEqual(new Date('2026-08-01'));
      const cifra = cripto.cifras.get(criada.valorCifrado as string)!;
      expect(cifra.texto).toBe('500000');
      expect(cifra.aad).toBe(
        aadDe('SalarioVigencia', 'valorCifrado', criada.id as string, 'esc-1'),
      );
    });

    it('PUT repetido (mesmo desde) corrige o valor e reabre a vigência, sem criar linha', async () => {
      const tx = txFalso();
      tx.salarioVigencia.findFirst.mockResolvedValueOnce({
        id: 'sv-1',
        desde: new Date('2026-08-01'),
      });
      const { service, cripto } = criarServico(tx);
      await service.gravar('esc-1', 'usr-1', 'vinc-1', { ...BASE, salario });
      expect(tx.salarioVigencia.create).not.toHaveBeenCalled();
      expect(tx.salarioVigencia.update).toHaveBeenCalledTimes(1);
      const atualizada = arg0(tx.salarioVigencia.update);
      expect(atualizada.where).toEqual({ id: 'sv-1' });
      expect(reg(atualizada.data).ate).toBeNull();
      expect(
        cripto.cifras.get(reg(atualizada.data).valorCifrado as string)!.aad,
      ).toBe(aadDe('SalarioVigencia', 'valorCifrado', 'sv-1', 'esc-1'));
    });

    it('reajuste que retroagiria antes da vigência aberta é rejeitado', async () => {
      const tx = txFalso();
      tx.salarioVigencia.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'sv-aberta',
          desde: new Date('2026-08-01'),
        });
      const { service } = criarServico(tx);
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-1', {
          ...BASE,
          salario: { valorCentavos: 550000, desde: '2026-05-01' },
        }),
      ).rejects.toThrow('salario nao pode retroagir antes da vigencia aberta');
    });
  });

  describe('dependentes', () => {
    it('novo entra com padrões; atualizado mantém flags; ausente encerra com a data de hoje', async () => {
      const tx = txFalso();
      tx.dependenteFolha.findMany.mockResolvedValue([
        {
          id: 'dep-1',
          nomeCifrado: 'n1',
          cpfCifrado: 'c1',
          paraIrrf: true,
          paraSalarioFamilia: true,
          desde: new Date('2026-02-01'),
          ate: null,
        },
        {
          id: 'dep-2',
          nomeCifrado: 'n2',
          cpfCifrado: 'c2',
          paraIrrf: true,
          paraSalarioFamilia: false,
          desde: new Date('2026-02-01'),
          ate: null,
        },
      ]);
      const { service, cripto } = criarServico(tx);
      await service.gravar('esc-1', 'usr-1', 'vinc-1', {
        ...BASE,
        dependentes: [
          {
            id: 'dep-1',
            nome: 'Pedro Segundo',
            cpf: '11111111111',
            desde: '2026-02-01',
          },
          { nome: 'Lucas Terceiro', cpf: '22222222222', desde: '2026-11-01' },
        ],
      });
      // dep-1 atualizado mantendo as flags antigas (não enviadas no PUT):
      expect(tx.dependenteFolha.update).toHaveBeenCalledTimes(1);
      const upd = arg0(tx.dependenteFolha.update);
      expect(upd.where).toEqual({ id: 'dep-1' });
      expect(reg(upd.data).paraSalarioFamilia).toBe(true);
      expect(cripto.cifras.get(reg(upd.data).nomeCifrado as string)!.aad).toBe(
        aadDe('DependenteFolha', 'nomeCifrado', 'dep-1', 'esc-1'),
      );
      // Lucas entrou com defaults paraIrrf=true, paraSalarioFamilia=false:
      const nova = reg(arg0(tx.dependenteFolha.create).data);
      expect(nova.paraIrrf).toBe(true);
      expect(nova.paraSalarioFamilia).toBe(false);
      // dep-2 saiu da lista → encerra HOJE (dia civil), nunca apagado:
      expect(tx.dependenteFolha.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['dep-2'] } },
        data: { ate: new Date('2026-12-07') },
      });
    });

    it('id de dependente que não está ativo é rejeitado', async () => {
      const tx = txFalso();
      tx.dependenteFolha.findMany.mockResolvedValue([]);
      const { service } = criarServico(tx);
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-1', {
          ...BASE,
          dependentes: [
            {
              id: '00000000-0000-4000-8000-000000000000',
              nome: 'Sem Dono',
              cpf: '33333333333',
              desde: '2026-11-01',
            },
          ],
        }),
      ).rejects.toThrow('dependente nao encontrado');
    });
  });

  describe('obter', () => {
    it('sem mestre é 404', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      await expect(service.obter('esc-1', 'usr-1', 'vinc-1')).rejects.toThrow(
        'mestre nao encontrado',
      );
    });

    it('mestre existente audita LEU e devolve tudo decifrado', async () => {
      const tx = txFalso();
      const { service, cripto, auditoria } = criarServico(tx);
      const salarioCifrado = cripto.cifrar(
        'esc-1',
        '500000',
        aadDe('SalarioVigencia', 'valorCifrado', 'sv-1', 'esc-1'),
      );
      const nomeCifrado = cripto.cifrar(
        'esc-1',
        'Pedro',
        aadDe('DependenteFolha', 'nomeCifrado', 'dep-1', 'esc-1'),
      );
      const cpfCifrado = cripto.cifrar(
        'esc-1',
        '11111111111',
        aadDe('DependenteFolha', 'cpfCifrado', 'dep-1', 'esc-1'),
      );
      const pencaoCifrada = cripto.cifrar(
        'esc-1',
        '{"tipo":"FIXO","valorCentavos":50000}',
        aadDe('MestreFolha', 'pencao', 'mestre-1', 'esc-1'),
      );
      tx.mestreFolha.findUnique.mockResolvedValue(
        linhaMestre({
          pencao: pencaoCifrada,
          salarios: [
            {
              id: 'sv-1',
              desde: new Date('2026-03-01'),
              ate: null,
              valorCifrado: salarioCifrado,
            },
          ],
          dependentes: [
            {
              id: 'dep-1',
              nomeCifrado,
              cpfCifrado,
              paraIrrf: true,
              paraSalarioFamilia: false,
              desde: new Date('2026-02-01'),
              ate: null,
            },
          ],
        }),
      );
      const saida = await service.obter('esc-1', 'usr-1', 'vinc-1');
      expect(auditoria.registrar).toHaveBeenCalledWith(
        tx,
        expect.anything(),
        'LEU',
        'MestreFolha',
        'mestre-1',
      );
      expect(saida.pencao).toEqual({ tipo: 'FIXO', valorCentavos: 50000 });
      expect(saida.dadosBancarios).toBeNull();
      expect(saida.salarios).toEqual([
        { id: 'sv-1', desde: '2026-03-01', ate: null, valorCentavos: 500000 },
      ]);
      expect(saida.dependentes).toEqual([
        {
          id: 'dep-1',
          nome: 'Pedro',
          cpf: '11111111111',
          paraIrrf: true,
          paraSalarioFamilia: false,
          desde: '2026-02-01',
          ate: null,
        },
      ]);
    });
  });

  describe('salariosDaCompetencia (porta do cálculo)', () => {
    it('sem mestre é 404', async () => {
      const tx = txFalso();
      const { service } = criarServico(tx);
      await expect(
        service.salariosDaCompetencia(tx as never, 'esc-1', 'vinc-1', {
          ano: 2026,
          mes: 7,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('sem vigência tocando a competência é 422 (lote bloqueado)', async () => {
      const tx = txFalso();
      tx.mestreFolha.findUnique.mockResolvedValue({
        id: 'mestre-1',
        salarios: [],
      });
      const { service } = criarServico(tx);
      await expect(
        service.salariosDaCompetencia(tx as never, 'esc-1', 'vinc-1', {
          ano: 2026,
          mes: 7,
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('devolve as vigências que tocam a competência decifradas, com datas civis', async () => {
      const tx = txFalso();
      const { service, cripto } = criarServico(tx);
      const v1 = cripto.cifrar(
        'esc-1',
        '500000',
        aadDe('SalarioVigencia', 'valorCifrado', 'sv-1', 'esc-1'),
      );
      const v2 = cripto.cifrar(
        'esc-1',
        '550000',
        aadDe('SalarioVigencia', 'valorCifrado', 'sv-2', 'esc-1'),
      );
      tx.mestreFolha.findUnique.mockResolvedValue({
        id: 'mestre-1',
        salarios: [
          {
            id: 'sv-1',
            desde: new Date('2026-03-01'),
            ate: new Date('2026-06-30'),
            valorCifrado: v1,
          },
          {
            id: 'sv-2',
            desde: new Date('2026-07-16'),
            ate: null,
            valorCifrado: v2,
          },
        ],
      });
      const saida = await service.salariosDaCompetencia(
        tx as never,
        'esc-1',
        'vinc-1',
        {
          ano: 2026,
          mes: 7,
        },
      );
      expect(saida).toEqual([
        { desde: '2026-03-01', ate: '2026-06-30', valorCentavos: 500000 },
        { desde: '2026-07-16', ate: null, valorCentavos: 550000 },
      ]);
      // a consulta filtra por sobreposição com a competência:
      const include = reg(arg0(tx.mestreFolha.findUnique).include);
      const where = reg(reg(include.salarios).where);
      expect(where.desde).toEqual({ lte: new Date(Date.UTC(2026, 6, 31)) });
      expect(where.OR).toEqual([
        { ate: null },
        { ate: { gte: new Date(Date.UTC(2026, 6, 1)) } },
      ]);
    });
  });

  describe('gerar da admissao (16b)', () => {
    const GERAR = { vinculoId: 'vinc-1', cbo: '415105' };
    const VINCULO = () => ({
      pessoaId: 'pes-1',
      empresaClienteId: 'emp-1',
      dataAdmissao: new Date('2026-11-20'),
    });
    const FOLHA_COM_BANCO = (): Reg => ({
      ...FOLHA_VAZIA,
      banco: {
        banco: '341',
        agencia: '1234',
        conta: '123456',
        tipo: 'CORRENTE',
      },
    });

    it('prefill completo: banco cifrado vira mestre cifrado, dependentes com flags falsas, convenção da empresa', async () => {
      const tx = txFalso();
      tx.vinculo.findFirst.mockResolvedValue(VINCULO());
      tx.admissao.findFirst.mockResolvedValue({ id: 'adm-1' });
      tx.empresaCliente.findFirst.mockResolvedValue({
        convencaoPadraoId: 'conv-padrao',
      });
      tx.convencaoFolha.findFirst.mockResolvedValue({ id: 'conv-padrao' });
      const { service, cripto, auditoria } = criarServico(
        tx,
        folhaFalsa({
          ...FOLHA_COM_BANCO(),
          dependentes: [
            {
              nome: 'Pedro Filho',
              cpf: '11111111111',
              nascimento: '2015-03-10',
              parentesco: 'FILHO',
            },
            {
              nome: 'Sem Cpf Valido',
              cpf: '12',
              nascimento: '2016-01-01',
              parentesco: 'FILHO',
            },
          ],
        }),
      );
      const saida = await service.gerar('esc-1', 'usr-1', GERAR);

      // A admissão amarra pessoa + empresa do vínculo, status e data (D1): admissão de outra
      // pessoa ou de outra empresa não é lida; a mais recente por completaEm manda.
      const consulta = arg0(tx.admissao.findFirst);
      expect(consulta.where).toMatchObject({
        escritorioId: 'esc-1',
        pessoaId: 'pes-1',
        empresaClienteId: 'emp-1',
        status: { in: ['COMPLETA', 'EXPORTADA'] },
      });
      expect(consulta.where.dataInicio).toEqual({
        lte: new Date('2026-12-07T12:00:00Z'),
      });
      expect(consulta.orderBy).toEqual({ completaEm: 'desc' });

      const criado = reg(arg0(tx.mestreFolha.upsert).create);
      const mestreId = criado.id as string;
      // Banco: sai do candidato cifrado, entra no mestre cifrado com AAD da linha do mestre;
      // o `tipo` do candidato não tem destino (D4).
      const banco = cripto.cifras.get(criado.dadosBancarios as string)!;
      expect(banco.texto).toBe(
        '{"banco":"341","agencia":"1234","conta":"123456"}',
      );
      expect(banco.aad).toBe(
        aadDe('MestreFolha', 'dadosBancarios', mestreId, 'esc-1'),
      );
      expect(criado.convencaoFolhaId).toBe('conv-padrao');

      // Dependentes: só o de CPF válido entra, com flags falsas e desde da admissão (D2).
      expect(tx.dependenteFolha.create).toHaveBeenCalledTimes(1);
      const dep = reg(arg0(tx.dependenteFolha.create).data);
      expect(dep.paraIrrf).toBe(false);
      expect(dep.paraSalarioFamilia).toBe(false);
      expect(dep.desde).toEqual(new Date('2026-11-20'));
      const nome = cripto.cifras.get(dep.nomeCifrado as string)!;
      expect(nome.texto).toBe('Pedro Filho');
      expect(nome.aad).toBe(
        aadDe('DependenteFolha', 'nomeCifrado', dep.id as string, 'esc-1'),
      );

      // Auditoria só CRIOU, no mesmo caminho do PUT.
      expect(auditoria.registrar).toHaveBeenCalledWith(
        tx,
        { escritorioId: 'esc-1', usuarioId: 'usr-1' },
        'CRIOU',
        'MestreFolha',
        mestreId,
      );
      // faltando em ordem fixa: salário sempre; banco veio; dependente entrou com flag falsa.
      expect(saida.cbo).toBe('415105');
      expect(saida.faltando).toEqual(['salario', 'dependentes']);
    });

    it('sem admissão COMPLETA/EXPORTADA da pessoa: só o cbo, faltando completo, candidato não é lido', async () => {
      const tx = txFalso(); // admissao.findFirst default: null (só existe de outra pessoa/empresa).
      tx.vinculo.findFirst.mockResolvedValue(VINCULO());
      const folha = folhaFalsa();
      const { service } = criarServico(tx, folha);
      const saida = await service.gerar('esc-1', 'usr-1', GERAR);
      expect(folha.ler).not.toHaveBeenCalled();
      const criado = reg(arg0(tx.mestreFolha.upsert).create);
      expect('dadosBancarios' in criado).toBe(false);
      // convencaoFolhaId sai undefined do service (o campo existe em `campos` mas nao e gravado).
      expect(criado.convencaoFolhaId).toBeUndefined();
      expect(tx.dependenteFolha.create).not.toHaveBeenCalled();
      expect(saida.faltando).toEqual(['salario', 'banco']);
    });

    it('com admissão mas sem FolhaCandidato: só o cbo e faltando [salario, banco]', async () => {
      const tx = txFalso();
      tx.vinculo.findFirst.mockResolvedValue(VINCULO());
      tx.admissao.findFirst.mockResolvedValue({ id: 'adm-1' });
      const folha = folhaFalsa(); // sem linha: todos os campos vazios (padrão do repositorio).
      const { service } = criarServico(tx, folha);
      const saida = await service.gerar('esc-1', 'usr-1', GERAR);
      expect(folha.ler).toHaveBeenCalledWith(tx, 'esc-1', 'pes-1');
      expect('dadosBancarios' in reg(arg0(tx.mestreFolha.upsert).create)).toBe(
        false,
      );
      expect(saida.faltando).toEqual(['salario', 'banco']);
    });

    it('banco sem dependentes declarados: ausente não é pendência, faltando só salario', async () => {
      const tx = txFalso();
      tx.vinculo.findFirst.mockResolvedValue(VINCULO());
      tx.admissao.findFirst.mockResolvedValue({ id: 'adm-1' });
      const { service } = criarServico(tx, folhaFalsa(FOLHA_COM_BANCO()));
      const saida = await service.gerar('esc-1', 'usr-1', GERAR);
      expect(saida.faltando).toEqual(['salario']);
    });

    it('vínculo que já tem mestre é 409 mestre ja existe, sem gravar', async () => {
      const tx = txFalso();
      tx.vinculo.findFirst.mockResolvedValue(VINCULO());
      tx.mestreFolha.findUnique.mockResolvedValue({ id: 'mestre-velho' });
      const { service } = criarServico(tx);
      await expect(service.gerar('esc-1', 'usr-1', GERAR)).rejects.toThrow(
        ConflictException,
      );
      await expect(service.gerar('esc-1', 'usr-1', GERAR)).rejects.toThrow(
        'mestre ja existe',
      );
      expect(tx.mestreFolha.upsert).not.toHaveBeenCalled();
    });

    it('vínculo inexistente (ou de outro escritório) é 404 vinculo nao encontrado', async () => {
      const tx = txFalso();
      tx.vinculo.findFirst.mockResolvedValue(null);
      const { service } = criarServico(tx);
      await expect(service.gerar('esc-1', 'usr-1', GERAR)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.gerar('esc-1', 'usr-1', GERAR)).rejects.toThrow(
        'vinculo nao encontrado',
      );
      expect(tx.mestreFolha.upsert).not.toHaveBeenCalled();
    });

    it('create-only: mestre visto dentro da transacao (pos-lock) e 409 sem gravar nem auditar', async () => {
      // O caminho atomico do 409: o concorrente comita depois da checagem rapida do gerar e
      // antes desta leitura. gravar com somenteCriar ve o mestre e recusa — nunca ALTEROU
      // silencioso nem dependente com desde < ate (revisor, item 1).
      const tx = txFalso();
      tx.mestreFolha.findUnique.mockResolvedValue({ id: 'mestre-concorrente' });
      const { service, auditoria } = criarServico(tx);
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-1', BASE, {
          somenteCriar: true,
        }),
      ).rejects.toThrow(ConflictException);
      await expect(
        service.gravar('esc-1', 'usr-1', 'vinc-1', BASE, {
          somenteCriar: true,
        }),
      ).rejects.toThrow('mestre ja existe');
      expect(tx.mestreFolha.upsert).not.toHaveBeenCalled();
      expect(auditoria.registrar).not.toHaveBeenCalled();
    });
  });
});
