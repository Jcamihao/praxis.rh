import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AtualizarVinculoDto, NaDataVinculoDto } from './dto';

// Validacao de entrada da rota GET /vinculos/:id/na-data (o pipe do Nest usa estas mesmas regras).
const erros = (data: unknown) =>
  validateSync(plainToInstance(NaDataVinculoDto, { data }));

describe('NaDataVinculoDto', () => {
  it('data ausente = erro', () => {
    expect(erros(undefined).length).toBeGreaterThan(0);
  });

  it('formato invalido (abc, 2026/12/09) = erro', () => {
    expect(erros('abc').length).toBeGreaterThan(0);
    expect(erros('2026/12/09').length).toBeGreaterThan(0);
  });

  it('data inexistente no calendario (2026-02-30) = erro', () => {
    expect(erros('2026-02-30').length).toBeGreaterThan(0);
  });

  it('data real (2026-12-09) passa', () => {
    expect(erros('2026-12-09')).toEqual([]);
  });
});

describe('AtualizarVinculoDto: cargo sem espacos nas pontas', () => {
  it('cargo com espacos nas pontas chega aparado', () => {
    const dto = plainToInstance(AtualizarVinculoDto, { cargo: '  Pleno  ' });
    expect(dto.cargo).toBe('Pleno');
  });
});
