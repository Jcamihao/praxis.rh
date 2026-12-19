import {
  conferirTabelas,
  DIAS_PADRAO,
  formatarCobertura,
  lerDias,
  temAviso,
} from './conferir-tabelas-legais';
import { ErroDeUso } from './criar-escritorio';

const TIPOS = ['INSS', 'IRRF_MENSAL', 'MINIMO', 'SALARIO_FAMILIA'];
const todos = (de: string, ate: string | null) =>
  TIPOS.map((tipo) => ({ tipo, de, ate }));
const porta = (
  linhas: Array<{ tipo: string; de: string; ate: string | null }>,
) => ({
  listar: () => Promise.resolve(linhas),
});

describe('lerDias', () => {
  it('padrao de 90 dias sem argumento', () => {
    expect(lerDias([])).toBe(DIAS_PADRAO);
    expect(DIAS_PADRAO).toBe(90);
  });

  it('--dias N', () => {
    expect(lerDias(['--dias', '30'])).toBe(30);
  });

  it('valor invalido ou flag desconhecida: erro de uso', () => {
    expect(() => lerDias(['--dias', 'x'])).toThrow(ErroDeUso);
    expect(() => lerDias(['--dias', '-1'])).toThrow(ErroDeUso);
    expect(() => lerDias(['--outra'])).toThrow(ErroDeUso);
  });
});

describe('conferirTabelas', () => {
  it('sem nenhuma tabela: aviso para cada tipo exigido', async () => {
    const cobertura = await conferirTabelas(porta([]), 90, '2099-06-01');
    expect(temAviso(cobertura)).toBe(true);
    expect(cobertura).toHaveLength(4);
  });

  it('cobertura que acaba em 10 dias sem sucessora: avisa', async () => {
    const cobertura = await conferirTabelas(
      porta(todos('2099-01-01', '2099-06-11')),
      90,
      '2099-06-01',
    );
    expect(temAviso(cobertura)).toBe(true);
  });

  it('cobertura que acaba em 10 dias com sucessora: passa', async () => {
    const cobertura = await conferirTabelas(
      porta([
        ...todos('2099-01-01', '2099-06-11'),
        ...todos('2099-06-12', null),
      ]),
      90,
      '2099-06-01',
    );
    expect(temAviso(cobertura)).toBe(false);
  });

  it('vigencia aberta cobrindo hoje: passa', async () => {
    const cobertura = await conferirTabelas(
      porta(todos('2099-01-01', null)),
      90,
      '2099-06-01',
    );
    expect(temAviso(cobertura)).toBe(false);
  });
});

describe('formatarCobertura', () => {
  it('mostra tipo, datas e aviso, sem fonte', async () => {
    const cobertura = await conferirTabelas(
      porta([{ tipo: 'INSS', de: '2099-01-01', ate: '2099-06-01' }]),
      90,
      '2099-06-01',
    );
    const linhas = formatarCobertura(cobertura);
    expect(linhas[0]).toBe('INSS: 2099-01-01..2099-06-01 AVISO VENCE_EM_BREVE');
    expect(linhas[1]).toBe(
      'IRRF_MENSAL: sem vigencia AVISO SEM_COBERTURA_HOJE',
    );
  });
});
