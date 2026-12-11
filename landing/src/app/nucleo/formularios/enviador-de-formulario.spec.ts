import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EnviadorDeFormulario } from './enviador-de-formulario';

const ENDERECO_REAL = 'https://servico.exemplo/f/abc123';
const ENDERECO_NAO_TROCADO = 'https://x.io/f/SEU_ID_AVISO';
const CORPO = { email: 'a@b.com', formulario: 'aviso', pagina: '/' };

describe('EnviadorDeFormulario', () => {
  let fetchEspiao: ReturnType<typeof vi.fn>;
  const enviadorDev = new EnviadorDeFormulario(false);
  const enviadorProducao = new EnviadorDeFormulario(true);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    fetchEspiao = vi.fn();
    vi.stubGlobal('fetch', fetchEspiao);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('simula o envio em dev com SEU_ID, sem chamar a rede nem registrar dados', async () => {
    const promessa = enviadorDev.enviar(ENDERECO_NAO_TROCADO, CORPO);
    await vi.advanceTimersByTimeAsync(700);
    expect(await promessa).toBe('simulado');
    expect(fetchEspiao).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(
      'a@b.com',
    );
  });

  it('simula em dev quando o endereço é vazio', async () => {
    const promessa = enviadorDev.enviar('', CORPO);
    await vi.advanceTimersByTimeAsync(700);
    expect(await promessa).toBe('simulado');
  });

  it('em produção, falha com SEU_ID e não chama a rede', async () => {
    expect(await enviadorProducao.enviar(ENDERECO_NAO_TROCADO, CORPO)).toBe(
      'falhou',
    );
    expect(fetchEspiao).not.toHaveBeenCalled();
  });

  it('em produção, falha com endereço vazio e não chama a rede', async () => {
    expect(await enviadorProducao.enviar('', CORPO)).toBe('falhou');
    expect(fetchEspiao).not.toHaveBeenCalled();
  });

  it('em produção, faz POST em JSON, sem dado na URL', async () => {
    fetchEspiao.mockResolvedValue({ ok: true });
    expect(await enviadorProducao.enviar(ENDERECO_REAL, CORPO)).toBe('enviado');
    const [url, opcoes] = fetchEspiao.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(ENDERECO_REAL);
    expect(opcoes.method).toBe('POST');
    expect(opcoes.body).toBe(JSON.stringify(CORPO));
    expect(opcoes.credentials).toBe('omit');
    expect(opcoes.referrerPolicy).toBe('no-referrer');
    expect(opcoes.headers).toEqual({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    });
  });

  it('envia com limite de tempo no fetch', async () => {
    fetchEspiao.mockResolvedValue({ ok: true });
    await enviadorProducao.enviar(ENDERECO_REAL, CORPO);
    const [, opcoes] = fetchEspiao.mock.calls[0] as [string, RequestInit];
    expect(opcoes.signal).toBeInstanceOf(AbortSignal);
  });

  it('devolve falhou em timeout, para o botão voltar a habilitar', async () => {
    fetchEspiao.mockRejectedValue(
      new DOMException('tempo esgotado', 'TimeoutError'),
    );
    expect(await enviadorProducao.enviar(ENDERECO_REAL, CORPO)).toBe('falhou');
  });

  it('devolve falhou em cancelamento por abort', async () => {
    fetchEspiao.mockRejectedValue(new DOMException('abortado', 'AbortError'));
    expect(await enviadorProducao.enviar(ENDERECO_REAL, CORPO)).toBe('falhou');
  });

  it('devolve falhou em erro de rede', async () => {
    fetchEspiao.mockRejectedValue(new TypeError('rede'));
    expect(await enviadorProducao.enviar(ENDERECO_REAL, CORPO)).toBe('falhou');
  });

  it('devolve falhou em resposta não-ok', async () => {
    fetchEspiao.mockResolvedValue({ ok: false, status: 500 });
    expect(await enviadorProducao.enviar(ENDERECO_REAL, CORPO)).toBe('falhou');
  });
});
