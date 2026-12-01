import { ExecutionContext, HttpException } from '@nestjs/common';
import {
  chaveEmail,
  chaveIp,
  ipDaRequisicao,
  JANELA_MS,
  LimiteLoginGuard,
  LimiteTentativasService,
  MAX_FALHAS_EMAIL,
  MAX_FALHAS_IP,
} from './limite-tentativas.guard';

// O e2e cobre o fluxo HTTP. Aqui ficam o que ele nao alcanca: janela de 15 min (relogio falso),
// janela fixa (falha nova nao estende), valores exatos e agrupamento de IP.
describe('LimiteTentativasService', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('so recusa quando o numero de falhas chega ao maximo (nem uma antes)', () => {
    const s = new LimiteTentativasService();
    const k = chaveEmail('a@b.com');
    for (let i = 0; i < 4; i++) s.registrarFalha([k]);
    expect(s.restante(k, MAX_FALHAS_EMAIL)).toBe(0);
    s.registrarFalha([k]);
    expect(s.restante(k, MAX_FALHAS_EMAIL)).toBeGreaterThan(0);
  });

  it('maximos sao 5 por e-mail e 20 por IP, janela de 15 minutos', () => {
    expect(MAX_FALHAS_EMAIL).toBe(5);
    expect(MAX_FALHAS_IP).toBe(20);
    expect(JANELA_MS).toBe(15 * 60 * 1000);
  });

  it('espera devolvida e em segundos, ate 15 min, e cai com o tempo', () => {
    const s = new LimiteTentativasService();
    const k = chaveIp('1.2.3.4');
    for (let i = 0; i < 20; i++) s.registrarFalha([k]);
    expect(s.restante(k, MAX_FALHAS_IP)).toBe(15 * 60);
    jest.advanceTimersByTime(10 * 60 * 1000);
    expect(s.restante(k, MAX_FALHAS_IP)).toBe(5 * 60);
  });

  it('janela fixa: falha nova dentro da janela nao a estende', () => {
    const s = new LimiteTentativasService();
    const k = chaveEmail('a@b.com');
    for (let i = 0; i < 5; i++) s.registrarFalha([k]);
    jest.advanceTimersByTime(10 * 60 * 1000);
    s.registrarFalha([k]);
    expect(s.restante(k, MAX_FALHAS_EMAIL)).toBe(5 * 60);
  });

  it('passada a janela de 15 min o bloqueio acaba e a contagem recomeca do zero', () => {
    const s = new LimiteTentativasService();
    const k = chaveEmail('a@b.com');
    for (let i = 0; i < 5; i++) s.registrarFalha([k]);
    jest.advanceTimersByTime(JANELA_MS);
    expect(s.restante(k, MAX_FALHAS_EMAIL)).toBe(0);
    s.registrarFalha([k]);
    expect(s.restante(k, MAX_FALHAS_EMAIL)).toBe(0);
  });

  it('um minuto antes do fim da janela ainda esta bloqueado', () => {
    const s = new LimiteTentativasService();
    const k = chaveEmail('a@b.com');
    for (let i = 0; i < 5; i++) s.registrarFalha([k]);
    jest.advanceTimersByTime(JANELA_MS - 60 * 1000);
    expect(s.restante(k, MAX_FALHAS_EMAIL)).toBe(60);
  });
});

describe('chaves e IP', () => {
  it('chave de e-mail normaliza trim e caixa', () => {
    expect(chaveEmail('  ANA@Escritorio.com ')).toBe(
      chaveEmail('ana@escritorio.com'),
    );
  });

  it('IPv6 agrupa por /64; IPv4 fica como esta', () => {
    const a = ipDaRequisicao({ ip: '2001:db8:1:2:aaaa:bbbb:cccc:dddd' });
    const b = ipDaRequisicao({ ip: '2001:db8:1:2:1111:2222:3333:4444' });
    const outro = ipDaRequisicao({ ip: '2001:db8:1:3::1' });
    expect(a).toBe(b);
    expect(a).not.toBe(outro);
    expect(ipDaRequisicao({ ip: '203.0.113.7' })).toBe('203.0.113.7');
  });
});

describe('LimiteLoginGuard', () => {
  function rodar(
    limite: LimiteTentativasService,
    body: unknown,
    ip = '203.0.113.7',
  ) {
    const setHeader = jest.fn();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ ip, body }),
        getResponse: () => ({ setHeader }),
      }),
    } as unknown as ExecutionContext;
    let erro: HttpException | undefined;
    try {
      new LimiteLoginGuard(limite).canActivate(ctx);
    } catch (e) {
      erro = e as HttpException;
    }
    return { erro, setHeader };
  }

  it('429 com Retry-After igual a espera restante, corpo sem dado do e-mail', () => {
    const limite = new LimiteTentativasService();
    for (let i = 0; i < 5; i++) {
      limite.registrarFalha([chaveEmail('ana@escritorio.com')]);
    }
    const { erro, setHeader } = rodar(limite, { email: ' ANA@escritorio.com' });
    expect(erro?.getStatus()).toBe(429);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '900');
    expect(JSON.stringify(erro?.getResponse())).not.toContain('ana@');
  });

  it('corpo ausente, e-mail nao-texto ou lista nao quebram nem bloqueiam', () => {
    const limite = new LimiteTentativasService();
    expect(rodar(limite, undefined).erro).toBeUndefined();
    expect(rodar(limite, { email: 123 }).erro).toBeUndefined();
    expect(rodar(limite, { email: ['a@b.com'] }).erro).toBeUndefined();
  });

  it('e-mail nao-texto nao herda o contador de e-mail vazio de outra chave', () => {
    const limite = new LimiteTentativasService();
    for (let i = 0; i < 5; i++) {
      limite.registrarFalha([chaveEmail('ana@escritorio.com')]);
    }
    expect(
      rodar(limite, { email: 'outra@escritorio.com' }).erro,
    ).toBeUndefined();
  });
});

describe('LimiteTentativasService: janela por chave', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('registrarFalha com janela de 1 hora mantem a chave por 1 hora', () => {
    const s = new LimiteTentativasService();
    s.registrarFalha(['pub-link:x'], 60 * 60 * 1000);
    jest.advanceTimersByTime(16 * 60 * 1000);
    expect(s.restante('pub-link:x', 1)).toBeGreaterThan(0);
    jest.advanceTimersByTime(45 * 60 * 1000);
    expect(s.restante('pub-link:x', 1)).toBe(0);
  });
});
