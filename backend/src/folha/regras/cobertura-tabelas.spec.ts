import { avaliarCobertura, type VigenciaCarregada } from './cobertura-tabelas';

const HOJE = '2099-06-01';
const DIAS = 90;

const vigencia = (
  de: string,
  ate: string | null,
  tipo = 'INSS',
): VigenciaCarregada => ({
  tipo,
  de,
  ate,
});

// Avalia um tipo so: os demais tipos ficam sem tabela (aviso proprio, ignorado aqui).
const avisosDo = (vigencias: VigenciaCarregada[], hoje = HOJE, dias = DIAS) =>
  avaliarCobertura(vigencias, hoje, dias).find((c) => c.tipo === 'INSS')
    ?.avisos;

describe('avaliarCobertura (tabelas:conferir)', () => {
  it('sem nenhuma tabela do tipo: aviso de falta de cobertura', () => {
    expect(avisosDo([])).toEqual(['SEM_COBERTURA_HOJE']);
  });

  it('vigencia aberta: nao avisa', () => {
    expect(avisosDo([vigencia('2099-01-01', null)])).toEqual([]);
  });

  it('hoje e o ultimo dia sem sucessora: avisa (termina em 0 dias)', () => {
    expect(avisosDo([vigencia('2099-01-01', HOJE)])).toEqual([
      'VENCE_EM_BREVE',
    ]);
  });

  it('termina exatamente em N dias sem sucessora: avisa', () => {
    expect(avisosDo([vigencia('2099-01-01', '2099-08-30')])).toEqual([
      'VENCE_EM_BREVE',
    ]);
  });

  it('termina em N+1 dias: ainda nao avisa', () => {
    expect(avisosDo([vigencia('2099-01-01', '2099-08-31')])).toEqual([]);
  });

  it('termina em breve mas tem sucessora no dia seguinte: nao avisa', () => {
    expect(
      avisosDo([
        vigencia('2099-01-01', '2099-06-10'),
        vigencia('2099-06-11', null),
      ]),
    ).toEqual([]);
  });

  it('buraco de um dia apos o fim (sucessora so depois): avisa', () => {
    expect(
      avisosDo([
        vigencia('2099-01-01', '2099-06-10'),
        vigencia('2099-06-12', null),
      ]),
    ).toEqual(['VENCE_EM_BREVE', 'LACUNA']);
  });

  it('ja terminou antes de hoje: sem cobertura hoje', () => {
    expect(avisosDo([vigencia('2098-01-01', '2099-05-31')])).toEqual([
      'SEM_COBERTURA_HOJE',
    ]);
  });

  it('hoje e o primeiro dia da vigencia: cobre', () => {
    expect(avisosDo([vigencia(HOJE, null)])).toEqual([]);
  });

  it('vigencia que comeca depois de hoje: sem cobertura hoje', () => {
    expect(avisosDo([vigencia('2099-07-01', null)])).toEqual([
      'SEM_COBERTURA_HOJE',
    ]);
  });

  it('lacuna futura entre vigencias fechadas: avisa LACUNA', () => {
    expect(
      avisosDo([
        vigencia('2099-01-01', '2099-12-31'),
        vigencia('2100-02-01', '2100-12-31'),
      ]),
    ).toEqual(['LACUNA']);
  });

  it('vigencias adjacentes sem lacuna: nao avisa LACUNA', () => {
    expect(
      avisosDo([
        vigencia('2099-01-01', '2099-12-31'),
        vigencia('2100-01-01', null),
      ]),
    ).toEqual([]);
  });

  it('cada tipo da Folha aparece, mesmo sem tabela', () => {
    const tipos = avaliarCobertura([], HOJE, DIAS).map((c) => c.tipo);
    expect(tipos).toEqual(['INSS', 'IRRF_MENSAL', 'MINIMO', 'SALARIO_FAMILIA']);
  });
});
