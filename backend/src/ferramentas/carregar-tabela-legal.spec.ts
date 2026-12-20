import {
  ErroCargaTabela,
  paraRegistro,
  type RegistroTabela,
  validarTabelaCarga,
} from '../folha/regras/tabelas-carga';
import { ErroDeUso } from './criar-escritorio';
import {
  carregarTabela,
  executarCarga,
  formatarResultado,
  lerOpcoesCarga,
  type PortaTabelasLegais,
} from './carregar-tabela-legal';

// EXEMPLO FALSO, NAO USAR: valores ficticios so para teste.
const JSON_MINIMO = {
  tipo: 'MINIMO',
  de: '2099-01-01',
  ate: '2099-12-31',
  parametros: { valor: 100000 },
  faixas: [],
  fonte: 'EXEMPLO FALSO, NAO USAR',
};
const tabela = () => validarTabelaCarga(JSON_MINIMO);

function portaFalsa(existentes: RegistroTabela[] = []) {
  const inseridos: RegistroTabela[] = [];
  const porta: PortaTabelasLegais = {
    listarDoTipo: () => Promise.resolve(existentes),
    inserir: (registro) => {
      inseridos.push(registro);
      return Promise.resolve();
    },
  };
  return { porta, inseridos };
}

describe('carregarTabela', () => {
  it('dry-run: decide GRAVAR e nao grava', async () => {
    const { porta, inseridos } = portaFalsa();
    const r = await carregarTabela(porta, tabela(), true);
    expect(r.decisao).toBe('GRAVAR');
    expect(r.gravada).toBe(false);
    expect(inseridos).toHaveLength(0);
  });

  it('carga real: grava uma linha com id legivel e a fonte nos parametros', async () => {
    const { porta, inseridos } = portaFalsa();
    const r = await carregarTabela(porta, tabela(), false);
    expect(r.gravada).toBe(true);
    expect(inseridos).toHaveLength(1);
    expect(inseridos[0].id).toBe('tabelalegal-minimo-2099-01-01');
    expect(inseridos[0].parametros).toEqual({
      valor: 100000,
      fonte: 'EXEMPLO FALSO, NAO USAR',
    });
  });

  it('mesma tabela ja carregada: ja carregada, sem gravar', async () => {
    const { porta, inseridos } = portaFalsa([paraRegistro(tabela())]);
    const r = await carregarTabela(porta, tabela(), false);
    expect(r.decisao).toBe('JA_CARREGADA');
    expect(inseridos).toHaveLength(0);
  });

  it('vigencia sobreposta a tabela existente: recusa e nao grava', async () => {
    const existente = {
      ...paraRegistro(tabela()),
      id: 'outra',
      de: '2099-06-01',
    };
    const { porta, inseridos } = portaFalsa([existente]);
    await expect(carregarTabela(porta, tabela(), false)).rejects.toThrow(
      ErroCargaTabela,
    );
    expect(inseridos).toHaveLength(0);
  });
});

describe('formatarResultado', () => {
  it('dry-run mostra o que gravaria, so com tipo, datas e contagens', async () => {
    const { porta } = portaFalsa();
    const r = await carregarTabela(porta, tabela(), true);
    const texto = formatarResultado(r, true);
    expect(texto).toBe(
      'tipo=MINIMO de=2099-01-01 ate=2099-12-31 faixas=0 resultado=gravaria (dry-run, nada gravado)',
    );
    expect(texto).not.toContain('EXEMPLO');
  });
});

describe('lerOpcoesCarga', () => {
  it('le arquivo e dry-run', () => {
    expect(lerOpcoesCarga(['--arquivo', 'a.json', '--dry-run'])).toEqual({
      arquivo: 'a.json',
      dryRun: true,
    });
  });

  it('sem --arquivo: erro de uso', () => {
    expect(() => lerOpcoesCarga(['--dry-run'])).toThrow(ErroDeUso);
  });

  it('flag desconhecida: erro de uso', () => {
    expect(() => lerOpcoesCarga(['--arquivo', 'a.json', '--x'])).toThrow(
      ErroDeUso,
    );
  });
});

describe('executarCarga (antes de qualquer conexao)', () => {
  const opcoes = { arquivo: 'a.json', dryRun: true };

  it('sem DATABASE_URL_OWNER: erro de uso', async () => {
    await expect(executarCarga(opcoes, {})).rejects.toThrow(ErroDeUso);
  });

  it('arquivo ilegivel: erro de uso', async () => {
    await expect(
      executarCarga(opcoes, { DATABASE_URL_OWNER: 'postgresql://x' }, () => {
        throw new Error('ENOENT');
      }),
    ).rejects.toThrow(ErroDeUso);
  });

  it('JSON invalido: erro de validacao, sem eco do conteudo', async () => {
    await expect(
      executarCarga(
        opcoes,
        { DATABASE_URL_OWNER: 'postgresql://x' },
        () => '{segredo',
      ),
    ).rejects.toThrow('JSON invalido');
  });

  it('tabela fora das regras: erro de validacao, sem eco do valor', async () => {
    const json = JSON.stringify({ ...JSON_MINIMO, parametros: { valor: -7 } });
    const falha = await executarCarga(
      opcoes,
      { DATABASE_URL_OWNER: 'postgresql://x' },
      () => json,
    ).catch((erro: unknown) => erro);
    expect(falha).toBeInstanceOf(ErroCargaTabela);
    expect((falha as Error).message).not.toContain('-7');
  });
});
