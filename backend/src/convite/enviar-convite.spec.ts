import { enviarConvite } from './enviar-convite';
import {
  ErroEnvioFatal,
  ErroTransporteDesligado,
  type EnvioRequest,
  type TransporteEmail,
} from '../mensageria/transporte';

const DADOS = {
  destinatario: 'ana@escritorio.test',
  nome: 'Ana Teste',
  token: 'tokenSecretoDeTeste0123456789',
  urlApp: 'https://rh.exemplo.test',
};

function transporteQue(
  falha?: Error,
): TransporteEmail & { enviados: EnvioRequest[] } {
  const enviados: EnvioRequest[] = [];
  return {
    enviados,
    enviar: jest.fn((p: EnvioRequest) => {
      if (falha) return Promise.reject(falha);
      enviados.push(p);
      return Promise.resolve();
    }),
  };
}

describe('enviarConvite', () => {
  it('envia com destinatario, assunto e link; devolve ENVIADO', async () => {
    const t = transporteQue();
    await expect(enviarConvite(t, DADOS)).resolves.toBe('ENVIADO');
    const [envio] = t.enviados;
    expect(envio.para).toBe(DADOS.destinatario);
    expect(envio.assunto).toBe('Seu acesso ao Praxis RH');
    expect(envio.texto).toContain(
      `https://rh.exemplo.test/convite/${DADOS.token}`,
    );
    expect(envio.html).toContain('Definir minha senha');
  });

  it('transporte desligado devolve DESLIGADO', async () => {
    const t = transporteQue(new ErroTransporteDesligado());
    await expect(enviarConvite(t, DADOS)).resolves.toBe('DESLIGADO');
  });

  it('outro erro devolve FALHA sem repassar a mensagem', async () => {
    const t = transporteQue(new ErroEnvioFatal(`vazou ${DADOS.token}`));
    const resultado = await enviarConvite(t, DADOS);
    expect(resultado).toBe('FALHA');
    expect(JSON.stringify(resultado)).not.toContain(DADOS.token);
  });

  it.each(['', 'javascript:alert(1)//', 'ftp://x.test'])(
    'urlApp estranho (%p): nunca vira botao html; o envio sai em texto',
    async (urlApp) => {
      const t = transporteQue();
      await expect(enviarConvite(t, { ...DADOS, urlApp })).resolves.toBe(
        'ENVIADO',
      );
      const [envio] = t.enviados;
      expect(envio.html).toBeUndefined();
      expect(envio.texto).toContain(DADOS.token);
    },
  );

  it('o token so aparece no link do envio', async () => {
    const t = transporteQue();
    await enviarConvite(t, DADOS);
    const [envio] = t.enviados;
    expect(envio.assunto).not.toContain(DADOS.token);
    expect(envio.texto.split(DADOS.token)).toHaveLength(2);
  });
});
