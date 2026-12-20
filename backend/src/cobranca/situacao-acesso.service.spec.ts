import { CacheFatosCobranca } from './cache-fatos-cobranca';
import { SituacaoAcessoService } from './situacao-acesso.service';
import {
  type FatosDeCobranca,
  SituacaoAcessoRepositorio,
} from './situacao-acesso.repositorio';

const ESCRITORIO = '7d2b8e3a-1f4c-4b9e-9a61-2c5f0e8d7a10';
const URL_PAGAMENTO = 'https://pagamento.test/fatura';
const SESSENTA_SEGUNDOS = 60 * 1000;

// Vencimento e data civil (@db.Date chega a meia-noite UTC).
const vencimento = (iso: string) => new Date(`${iso}T00:00:00Z`);

function fatosComFaturaEm(iso: string): FatosDeCobranca {
  return {
    assinaturaCanceladaEm: null,
    faturaEmAberto: {
      vencimentoEm: vencimento(iso),
      urlPagamento: URL_PAGAMENTO,
    },
  };
}

// Sao Paulo = UTC-3. 2026-12-13 15:00Z e 12:00 do dia 13 em SP.
function montar(fatosIniciais: FatosDeCobranca | null) {
  let agora = new Date('2026-12-13T15:00:00Z');
  let fatos = fatosIniciais;
  const buscar = jest.fn(() => Promise.resolve(fatos));
  const repositorio = { buscar } as unknown as SituacaoAcessoRepositorio;
  const service = new SituacaoAcessoService(
    repositorio,
    new CacheFatosCobranca(),
    () => agora,
  );
  return {
    service,
    buscar,
    avancar: (ms: number) => {
      agora = new Date(agora.getTime() + ms);
    },
    trocarFatos: (novos: FatosDeCobranca | null) => {
      fatos = novos;
    },
    definirAgora: (iso: string) => {
      agora = new Date(iso);
    },
  };
}

describe('SituacaoAcessoService', () => {
  it('escritorio sem assinatura (null) fica LIBERADO', async () => {
    const { service } = montar(null);
    await expect(service.acessoDo(ESCRITORIO)).resolves.toEqual({
      acesso: 'LIBERADO',
      diasDeAtraso: 0,
      motivo: null,
      urlPagamento: null,
    });
  });

  it('fatura vencida ha 1 dia: AVISO com urlPagamento', async () => {
    const { service } = montar(fatosComFaturaEm('2026-12-12'));
    await expect(service.acessoDo(ESCRITORIO)).resolves.toEqual({
      acesso: 'AVISO',
      diasDeAtraso: 1,
      motivo: 'ASSINATURA_ATRASADA',
      urlPagamento: URL_PAGAMENTO,
    });
  });

  it('fatura vencida ha 3 dias: SOMENTE_LEITURA', async () => {
    const { service } = montar(fatosComFaturaEm('2026-12-10'));
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'SOMENTE_LEITURA',
      diasDeAtraso: 3,
    });
  });

  it('fatura vencida ha 6 dias: BLOQUEADO por atraso', async () => {
    const { service } = montar(fatosComFaturaEm('2026-12-07'));
    await expect(service.acessoDo(ESCRITORIO)).resolves.toEqual({
      acesso: 'BLOQUEADO',
      diasDeAtraso: 6,
      motivo: 'ASSINATURA_ATRASADA',
      urlPagamento: URL_PAGAMENTO,
    });
  });

  it('fatura que vence amanha nao gera atraso', async () => {
    const { service } = montar(fatosComFaturaEm('2026-12-14'));
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'LIBERADO',
      motivo: null,
    });
  });

  it('assinatura cancelada ha pouco: BLOQUEADO por cancelamento', async () => {
    const { service } = montar({
      assinaturaCanceladaEm: new Date('2026-12-01T00:00:00Z'),
      faturaEmAberto: null,
    });
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'BLOQUEADO',
      motivo: 'ASSINATURA_CANCELADA',
    });
  });

  it('a virada do dia civil e a de Sao Paulo, nao a de UTC', async () => {
    // Vencimento 10/12. 2026-12-12T02:30Z = 11/12 23:30 em SP: 1 dia de atraso (AVISO).
    const { service, definirAgora } = montar(fatosComFaturaEm('2026-12-10'));
    definirAgora('2026-12-12T02:30:00Z');
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'AVISO',
      diasDeAtraso: 1,
    });
    // 2026-12-12T03:30Z = 12/12 00:30 em SP: 2 dias de atraso (SOMENTE_LEITURA).
    definirAgora('2026-12-12T03:30:00Z');
    service.invalidar(ESCRITORIO);
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'SOMENTE_LEITURA',
      diasDeAtraso: 2,
    });
  });

  it('cache de 60 s: nao consulta de novo antes de 60 s e consulta depois', async () => {
    const { service, buscar, avancar } = montar(fatosComFaturaEm('2026-12-10'));
    await service.acessoDo(ESCRITORIO);
    avancar(SESSENTA_SEGUNDOS - 1);
    await service.acessoDo(ESCRITORIO);
    expect(buscar).toHaveBeenCalledTimes(1);
    avancar(1);
    await service.acessoDo(ESCRITORIO);
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it('fatura paga volta a liberar so depois do cache, ou na hora com invalidar', async () => {
    const { service, trocarFatos, avancar } = montar(
      fatosComFaturaEm('2026-12-07'),
    );
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'BLOQUEADO',
    });
    trocarFatos({ assinaturaCanceladaEm: null, faturaEmAberto: null });
    avancar(SESSENTA_SEGUNDOS - 1);
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'BLOQUEADO',
    });
    avancar(1);
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'LIBERADO',
    });
  });

  it('invalidar libera na hora depois de pagamento', async () => {
    const { service, trocarFatos } = montar(fatosComFaturaEm('2026-12-07'));
    await service.acessoDo(ESCRITORIO);
    trocarFatos(null);
    service.invalidar(ESCRITORIO);
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'LIBERADO',
    });
  });

  it('erro de banco libera, nao lanca e nao guarda o erro no cache', async () => {
    const buscar = jest
      .fn()
      .mockRejectedValueOnce(new Error('conexao caiu'))
      .mockResolvedValueOnce(fatosComFaturaEm('2026-12-07'));
    const repositorio = { buscar } as unknown as SituacaoAcessoRepositorio;
    const service = new SituacaoAcessoService(
      repositorio,
      new CacheFatosCobranca(),
      () => new Date('2026-12-13T15:00:00Z'),
    );
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'LIBERADO',
      motivo: null,
    });
    await expect(service.acessoDo(ESCRITORIO)).resolves.toMatchObject({
      acesso: 'BLOQUEADO',
    });
    expect(buscar).toHaveBeenCalledTimes(2);
  });
});
