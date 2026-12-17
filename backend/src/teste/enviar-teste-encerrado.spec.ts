import {
  ErroEnvioFatal,
  ErroTransporteDesligado,
  type EnvioRequest,
  type TransporteEmail,
} from '../mensageria/transporte';
import { enviarAvisoTesteEncerrado } from './enviar-teste-encerrado';

const DADOS = {
  destinatario: 'admin@exemplo.test',
  nome: 'Ana',
  urlApp: 'https://app.exemplo.test',
};

function transporteQueGuarda() {
  const enviados: EnvioRequest[] = [];
  const transporte: TransporteEmail = {
    enviar: (p) => {
      enviados.push(p);
      return Promise.resolve();
    },
  };
  return { transporte, enviados };
}

describe('enviarAvisoTesteEncerrado', () => {
  it('envia ao destinatario com o assunto fixo e devolve ENVIADO', async () => {
    const { transporte, enviados } = transporteQueGuarda();
    await expect(enviarAvisoTesteEncerrado(transporte, DADOS)).resolves.toBe(
      'ENVIADO',
    );
    expect(enviados).toHaveLength(1);
    expect(enviados[0].para).toBe('admin@exemplo.test');
    expect(enviados[0].assunto).toBe('Seu teste grátis do praxis.rh terminou');
  });

  it('escapa o nome no html (sem tag viva)', async () => {
    const { transporte, enviados } = transporteQueGuarda();
    await enviarAvisoTesteEncerrado(transporte, {
      ...DADOS,
      nome: '<script>alert(1)</script>',
    });
    expect(enviados[0].html).toBeDefined();
    expect(enviados[0].html).not.toContain('<script');
    expect(enviados[0].html).toContain('&lt;script&gt;');
  });

  it('inclui o link da pesquisa so quando informado', async () => {
    const com = transporteQueGuarda();
    await enviarAvisoTesteEncerrado(com.transporte, {
      ...DADOS,
      urlPesquisa: 'https://pesquisa.exemplo.test/x',
    });
    expect(com.enviados[0].texto).toContain('https://pesquisa.exemplo.test/x');
    const sem = transporteQueGuarda();
    await enviarAvisoTesteEncerrado(sem.transporte, DADOS);
    expect(sem.enviados[0].texto).not.toContain('pesquisa');
  });

  it('transporte desligado: DESLIGADO; outro erro: FALHA (sem repassar a mensagem)', async () => {
    const desligado: TransporteEmail = {
      enviar: () => Promise.reject(new ErroTransporteDesligado()),
    };
    const falha: TransporteEmail = {
      enviar: () => Promise.reject(new ErroEnvioFatal('segredo-no-erro')),
    };
    await expect(enviarAvisoTesteEncerrado(desligado, DADOS)).resolves.toBe(
      'DESLIGADO',
    );
    await expect(enviarAvisoTesteEncerrado(falha, DADOS)).resolves.toBe(
      'FALHA',
    );
  });
});
