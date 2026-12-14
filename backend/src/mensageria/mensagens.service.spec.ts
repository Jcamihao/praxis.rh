import { aadDe } from '../criptografia/criptografia.service';
import {
  ErroEnvioFatal,
  ErroEnvioTransiente,
  ErroTransporteDesligado,
  ResendTransporte,
  TransporteEmail,
} from './transporte';
import { MensagensService } from './mensagens.service';

type Reg = Record<string, unknown>;
const reg = (v: unknown): Reg => v as Reg;
const arg0 = (m: jest.Mock<[Reg], Promise<unknown>>): Reg =>
  m.mock.calls[0][0] as Reg;
type Mock = jest.Mock<[Reg], Promise<unknown>>;
const mock = (): Mock => jest.fn() as Mock;

// Cripto falsa com registro (mesma da suite de folha): afirma AAD e round-trip.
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

function txFalso() {
  const tx = {
    mensagemEmail: {
      findFirst: mock(),
      findMany: mock(),
      findUnique: mock(),
      create: mock(),
      update: mock(),
    },
    usuario: { findFirst: mock() },
  };
  tx.mensagemEmail.findFirst.mockResolvedValue(null);
  tx.mensagemEmail.findMany.mockResolvedValue([]);
  tx.usuario.findFirst.mockResolvedValue({ email: 'admin@escritorio.com' });
  tx.mensagemEmail.findUnique.mockImplementation((a) =>
    Promise.resolve({ tentativas: 0, id: reg(a.where).id }),
  );
  tx.mensagemEmail.create.mockImplementation((a) =>
    Promise.resolve({ id: 'msg-1', ...reg(a.data) }),
  );
  tx.mensagemEmail.update.mockImplementation((a) =>
    Promise.resolve({ id: reg(a.where).id, ...reg(a.data) }),
  );
  return tx;
}

function transporteFalso(
  comportamento: 'ok' | 'transiente' | 'fatal' | 'desligado',
) {
  const chamadas: {
    para: string;
    assunto: string;
    texto: string;
    html?: string;
  }[] = [];
  const transporte: TransporteEmail = {
    enviar: (p) => {
      chamadas.push(p);
      if (comportamento === 'transiente')
        return Promise.reject(new ErroEnvioTransiente('resend 429'));
      if (comportamento === 'fatal')
        return Promise.reject(new ErroEnvioFatal('resend 400'));
      if (comportamento === 'desligado')
        return Promise.reject(new ErroTransporteDesligado());
      return Promise.resolve();
    },
  };
  return { transporte, chamadas };
}

function criarServico(
  tx: ReturnType<typeof txFalso>,
  comportamento: 'ok' | 'transiente' | 'fatal' | 'desligado' = 'ok',
) {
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
  const { transporte, chamadas } = transporteFalso(comportamento);
  const service = new MensagensService(
    tenant as never,
    auditoria,
    cripto,
    transporte,
    () => new Date('2026-12-09T12:00:00Z'),
  );
  return { service, cripto, auditoria, chamadas };
}

const MSG = {
  origem: 'TESTE' as const,
  destinatario: 'joao.marcos@gmail.com',
  assunto: 'Teste Praxis.rh',
  corpo: 'Se você leu isto, o Resend está plugado.',
};

describe('MensagensService.encaminhar', () => {
  it('enfileira cifrado com AAD da linha, mascara na coluna publica e audita CRIOU', async () => {
    const tx = txFalso();
    const { service, cripto, auditoria, chamadas } = criarServico(tx, 'ok');
    const saida = await service.encaminhar('esc-1', 'usr-1', {
      ...MSG,
      aguardar: true,
    });
    const criada = arg0(tx.mensagemEmail.create).data;
    const idCriado = criada.id as string;
    expect(criada.escritorioId).toBe('esc-1');
    expect(criada.origem).toBe('TESTE');
    expect(criada.destinatarioMascara).toBe('j***@g***.com');
    const destinatario = reg(
      cripto.cifras.get(criada.destinatarioCifrado as string),
    );
    expect(destinatario.texto).toBe('joao.marcos@gmail.com');
    expect(destinatario.aad).toBe(
      aadDe('MensagemEmail', 'destinatarioCifrado', idCriado, 'esc-1'),
    );
    expect(cripto.cifras.get(criada.assuntoCifrado as string)!.texto).toBe(
      'Teste Praxis.rh',
    );
    expect(auditoria.registrar).toHaveBeenCalledWith(
      tx,
      { escritorioId: 'esc-1', usuarioId: 'usr-1' },
      'CRIOU',
      'MensagemEmail',
      idCriado,
    );
    // envio saiu com o conteudo decifrado:
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].para).toBe('joao.marcos@gmail.com');
    expect(chamadas[0].assunto).toBe('Teste Praxis.rh');
    expect(chamadas[0].texto).toContain(
      'Se você leu isto, o Resend está plugado.',
    );
    expect(chamadas[0].html).toContain(
      'Se você leu isto, o Resend está plugado.',
    );
    expect(saida.estado).toBe('ENVIADA');
    const atualizada = arg0(tx.mensagemEmail.update).data;
    expect(atualizada.estado).toBe('ENVIADA');
    expect(atualizada.enviadoEm).toEqual(new Date('2026-12-09T12:00:00Z'));
  });

  it('transiente: FALHA com tentativas=1 e erro gravado', async () => {
    const tx = txFalso();
    const { service } = criarServico(tx, 'transiente');
    const saida = await service.encaminhar('esc-1', 'usr-1', {
      ...MSG,
      aguardar: true,
    });
    expect(saida.estado).toBe('FALHA');
    const dados = arg0(tx.mensagemEmail.update).data;
    expect(dados).toMatchObject({
      estado: 'FALHA',
      tentativas: 1,
      ultimoErro: 'resend 429',
    });
    expect(dados.enviadoEm).toBeUndefined();
  });

  it('fatal (400/401/403): vai direto a tentativas=5 — nao queima rate limit reenviando', async () => {
    const tx = txFalso();
    const { service } = criarServico(tx, 'fatal');
    const saida = await service.encaminhar('esc-1', 'usr-1', {
      ...MSG,
      aguardar: true,
    });
    expect(saida.estado).toBe('FALHA');
    expect(arg0(tx.mensagemEmail.update).data).toMatchObject({
      estado: 'FALHA',
      tentativas: 5,
    });
  });

  it('transporte desligado (sem chave): nada se perde, fica FILA com erro legivel', async () => {
    const tx = txFalso();
    const { service } = criarServico(tx, 'desligado');
    const saida = await service.encaminhar('esc-1', 'usr-1', {
      ...MSG,
      aguardar: true,
    });
    expect(saida.estado).toBe('FILA');
    const dados = arg0(tx.mensagemEmail.update).data;
    expect(dados.estado).toBe('FILA');
    expect(dados.ultimoErro).toBe('resend nao configurado');
    expect(dados.tentativas).toBeUndefined();
  });

  it('falha ao renderizar (url de botao invalida): envia texto puro sem html e nao derruba', async () => {
    const tx = txFalso();
    const { service, chamadas } = criarServico(tx, 'ok');
    const saida = await service.encaminhar('esc-1', 'usr-1', {
      ...MSG,
      corpo: 'Oi\n\n[botao:Abrir] javascript:alert(1)',
      aguardar: true,
    });
    expect(saida.estado).toBe('ENVIADA');
    expect(chamadas[0].html).toBeUndefined();
    expect(chamadas[0].texto).toBe('Oi\n\n[botao:Abrir] javascript:alert(1)');
  });

  it('testarEnvio manda para o e-mail do proprio usuario, a espera do resultado', async () => {
    const tx = txFalso();
    const { service, chamadas } = criarServico(tx, 'ok');
    const saida = await service.testarEnvio('esc-1', 'usr-1');
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].para).toBe('admin@escritorio.com');
    expect(chamadas[0].assunto).toBe('Teste de envio: Praxis RH');
    expect(chamadas[0].html).toContain('Equipe Praxis');
    expect(saida).toEqual({
      id: expect.any(String) as unknown,
      estado: 'ENVIADA',
    });
  });

  it('dedupe por (origem, referenciaId, diaChave): mesmo lembrete do dia nao duplica', async () => {
    const tx = txFalso();
    tx.mensagemEmail.findFirst.mockResolvedValue({
      id: 'msg-antiga',
      estado: 'ENVIADA',
      referenciaId: 'adm-1',
      diaChave: '2026-12-09',
    });
    const { service } = criarServico(tx, 'ok');
    const saida = await service.encaminhar('esc-1', 'usr-1', {
      ...MSG,
      origem: 'LEMBRETE_ADMISSAO',
      referenciaId: 'adm-1',
      diaChave: '2026-12-09',
      aguardar: true,
    });
    expect(saida).toEqual({ id: 'msg-antiga', estado: 'ENVIADA' });
    expect(tx.mensagemEmail.create).not.toHaveBeenCalled();
    const where = arg0(tx.mensagemEmail.findFirst).where;
    expect(where).toMatchObject({
      origem: 'LEMBRETE_ADMISSAO',
      referenciaId: 'adm-1',
      diaChave: '2026-12-09',
    });
  });

  it('sem diaChave (link, aviso interno): nenhuma busca de dedupe', async () => {
    const tx = txFalso();
    const { service } = criarServico(tx, 'ok');
    await service.encaminhar('esc-1', 'usr-1', { ...MSG, aguardar: true });
    expect(tx.mensagemEmail.findFirst).not.toHaveBeenCalled();
  });
});

describe('MensagensService.drenar', () => {
  it('reenvia FILA/FALHA com tentativas < 5, cap 20, em ordem de criacao', async () => {
    const tx = txFalso();
    tx.mensagemEmail.findMany.mockResolvedValue([
      {
        id: 'msg-1',
        destinatarioCifrado: 'x',
        assuntoCifrado: 'y',
        corpoCifrado: 'z',
        tentativas: 1,
      },
    ]);
    const { service, cripto } = criarServico(tx, 'ok');
    // cifras com o AAD canônico para a decifragem do dreno:
    const d = cripto.cifrar(
      'esc-1',
      'a@b.com',
      aadDe('MensagemEmail', 'destinatarioCifrado', 'msg-1', 'esc-1'),
    );
    const s = cripto.cifrar(
      'esc-1',
      'assunto',
      aadDe('MensagemEmail', 'assuntoCifrado', 'msg-1', 'esc-1'),
    );
    const c = cripto.cifrar(
      'esc-1',
      'corpo',
      aadDe('MensagemEmail', 'corpoCifrado', 'msg-1', 'esc-1'),
    );
    tx.mensagemEmail.findMany.mockResolvedValue([
      {
        id: 'msg-1',
        destinatarioCifrado: d,
        assuntoCifrado: s,
        corpoCifrado: c,
        tentativas: 1,
      },
    ]);
    const saida = await service.drenar('esc-1', 'usr-1');
    expect(saida).toEqual({ enviadas: 1, falhas: 0, puladas: 0 });
    const where = arg0(tx.mensagemEmail.findMany).where;
    expect(where).toMatchObject({
      estado: { in: ['FILA', 'FALHA'] },
      tentativas: { lt: 5 },
    });
    expect(arg0(tx.mensagemEmail.findMany).take).toBe(20);
  });

  it('transiente no dreno incrementa a tentativa e conta falha', async () => {
    const tx = txFalso();
    const { service, cripto } = criarServico(tx, 'transiente');
    const d = cripto.cifrar(
      'esc-1',
      'a@b.com',
      aadDe('MensagemEmail', 'destinatarioCifrado', 'msg-1', 'esc-1'),
    );
    const s = cripto.cifrar(
      'esc-1',
      'assunto',
      aadDe('MensagemEmail', 'assuntoCifrado', 'msg-1', 'esc-1'),
    );
    const c = cripto.cifrar(
      'esc-1',
      'corpo',
      aadDe('MensagemEmail', 'corpoCifrado', 'msg-1', 'esc-1'),
    );
    tx.mensagemEmail.findMany.mockResolvedValue([
      {
        id: 'msg-1',
        destinatarioCifrado: d,
        assuntoCifrado: s,
        corpoCifrado: c,
        tentativas: 2,
      },
    ]);
    tx.mensagemEmail.findUnique.mockImplementation((a) =>
      Promise.resolve({ id: reg(a.where).id, tentativas: 2 }),
    );
    const saida = await service.drenar('esc-1', 'usr-1');
    expect(saida).toEqual({ enviadas: 0, falhas: 1, puladas: 0 });
    expect(arg0(tx.mensagemEmail.update).data).toMatchObject({ tentativas: 3 });
  });
});

describe('transporte Resend (unit)', () => {
  it('mapeia status: 429/5xx transiente, 400/401/403 fatal, 200 ok', async () => {
    const fetchFalso = (status: number, corpo: unknown = {}) => {
      const original = globalThis.fetch;
      globalThis.fetch = jest.fn(() =>
        Promise.resolve({
          ok: status >= 200 && status < 300,
          status,
          json: () => Promise.resolve(corpo),
          text: () => Promise.resolve(JSON.stringify(corpo)),
        }),
      ) as never;
      return () => {
        globalThis.fetch = original;
      };
    };
    const transporte = new ResendTransporte({
      url: 'https://api.stub/emails',
      apiKey: 're_teste',
      de: 'no-reply@praxishq.com.br',
    });
    let restaurar = fetchFalso(200, { id: 'e1' });
    await expect(
      transporte.enviar({ para: 'a@b.com', assunto: 's', texto: 't' }),
    ).resolves.toBeUndefined();
    restaurar();
    for (const status of [429, 500]) {
      restaurar = fetchFalso(status, { message: 'x' });
      await expect(
        transporte.enviar({ para: 'a@b.com', assunto: 's', texto: 't' }),
      ).rejects.toBeInstanceOf(ErroEnvioTransiente);
      restaurar();
    }
    for (const status of [400, 401, 403]) {
      restaurar = fetchFalso(status, {
        statusCode: String(status),
        message: 'x',
      });
      await expect(
        transporte.enviar({ para: 'a@b.com', assunto: 's', texto: 't' }),
      ).rejects.toBeInstanceOf(ErroEnvioFatal);
      restaurar();
    }
  });

  it('manda Authorization, User-Agent (sem ele, Resend devolve 403) e payload certo', async () => {
    const original = globalThis.fetch;
    const fetchMock = jest.fn((_url: unknown, init: unknown) => {
      void _url;
      void init;
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ id: 'e1' }),
      });
    });
    globalThis.fetch = fetchMock as never;
    try {
      const transporte = new ResendTransporte({
        url: 'https://api.stub/emails',
        apiKey: 're_teste',
        de: 'no-reply@praxishq.com.br',
      });
      await transporte.enviar({ para: 'a@b.com', assunto: 's', texto: 't' });
      const [url, init] = (fetchMock.mock.calls[0] ?? []) as [
        string,
        RequestInit,
      ];
      expect(url).toBe('https://api.stub/emails');
      const headers = init.headers as Record<string, string>;
      expect(headers['Authorization']).toBe('Bearer re_teste');
      expect(headers['User-Agent']).toContain('praxis-rh');
      expect(JSON.parse(init.body as string)).toEqual({
        from: 'no-reply@praxishq.com.br',
        to: ['a@b.com'],
        subject: 's',
        text: 't',
      });
      expect(init.signal).toBeInstanceOf(AbortSignal);
      await transporte.enviar({
        para: 'a@b.com',
        assunto: 's',
        texto: 't',
        html: '<p>t</p>',
      });
      const [, initHtml] = (fetchMock.mock.calls[1] ?? []) as [
        string,
        RequestInit,
      ];
      expect(JSON.parse(initHtml.body as string)).toMatchObject({
        text: 't',
        html: '<p>t</p>',
      });
    } finally {
      globalThis.fetch = original;
    }
  });
});
