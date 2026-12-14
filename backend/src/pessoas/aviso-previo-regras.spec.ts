import {
  exigirAvisoCoerente,
  type DadosAvisoPrevio,
} from './aviso-previo-regras';

const vinculo = { dataAdmissao: '2024-01-10', dataDesligamento: '2026-06-30' };
// 2 anos completos de casa: limite de 30 + 3 x 2 = 36 dias.
const base: DadosAvisoPrevio = {
  tipo: 'TRABALHADO',
  inicio: '2026-06-01',
  fim: '2026-07-06',
  reducao: 'NENHUMA',
};

describe('exigirAvisoCoerente', () => {
  it('aceita aviso dentro do limite (36 dias exatos)', () => {
    expect(() => exigirAvisoCoerente(base, vinculo)).not.toThrow();
  });

  it('recusa aviso de 37 dias (um acima do limite) com 422', () => {
    expect(() =>
      exigirAvisoCoerente({ ...base, fim: '2026-07-07' }, vinculo),
    ).toThrow('aviso previo acima do limite legal');
  });

  it('aviso de 1 dia vale (inicio igual ao fim)', () => {
    expect(() =>
      exigirAvisoCoerente(
        { ...base, inicio: '2026-06-30', fim: '2026-06-30' },
        vinculo,
      ),
    ).not.toThrow();
  });

  it('fim antes do inicio: 400', () => {
    expect(() =>
      exigirAvisoCoerente(
        { ...base, inicio: '2026-06-10', fim: '2026-06-09' },
        vinculo,
      ),
    ).toThrow('fim do aviso anterior ao inicio');
  });

  it('inicio antes da admissao: 400', () => {
    expect(() =>
      exigirAvisoCoerente(
        { ...base, inicio: '2024-01-09', fim: '2024-01-20' },
        vinculo,
      ),
    ).toThrow('inicio do aviso anterior a admissao');
  });

  it('reducao so vale no aviso trabalhado', () => {
    expect(() =>
      exigirAvisoCoerente(
        { ...base, tipo: 'INDENIZADO', reducao: 'DUAS_HORAS_POR_DIA' },
        vinculo,
      ),
    ).toThrow('reducao so vale no aviso trabalhado');
    expect(() =>
      exigirAvisoCoerente({ ...base, reducao: 'SETE_DIAS_CORRIDOS' }, vinculo),
    ).not.toThrow();
  });

  it('teto de 90 dias com 20 anos de casa', () => {
    const longo = {
      dataAdmissao: '2000-01-10',
      dataDesligamento: '2026-06-30',
    };
    expect(() =>
      exigirAvisoCoerente(
        { ...base, inicio: '2026-04-01', fim: '2026-06-29' },
        longo,
      ),
    ).not.toThrow();
    expect(() =>
      exigirAvisoCoerente(
        { ...base, inicio: '2026-04-01', fim: '2026-06-30' },
        longo,
      ),
    ).toThrow('aviso previo acima do limite legal');
  });

  it('o limite acompanha os anos completos: 1 dia antes do 2o aniversario vale 33 dias', () => {
    const quase = {
      dataAdmissao: '2024-07-01',
      dataDesligamento: '2026-06-30',
    };
    expect(() =>
      exigirAvisoCoerente(
        { ...base, inicio: '2026-05-29', fim: '2026-06-30' },
        quase,
      ),
    ).not.toThrow();
    expect(() =>
      exigirAvisoCoerente(
        { ...base, inicio: '2026-05-28', fim: '2026-06-30' },
        quase,
      ),
    ).toThrow('aviso previo acima do limite legal');
  });
});
