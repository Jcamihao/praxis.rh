import { describe, expect, it } from 'vitest';
import {
  rotuloVinculo,
  validarArea,
  validarNovaPessoa,
  vazioParaNulo,
  type VinculoPessoa,
} from './cadastro';

const base = {
  nome: 'Ana Souza',
  empresaClienteId: 'e1',
  cargo: 'Vendedora',
  dataAdmissao: '2026-12-05',
  area: null,
};

describe('validarNovaPessoa', () => {
  it('aceita o mínimo válido', () => {
    expect(validarNovaPessoa(base)).toBeNull();
  });

  it('recusa nome vazio, sem empresa, sem cargo e sem data', () => {
    expect(validarNovaPessoa({ ...base, nome: '   ' })).toBe(
      'Informe o nome da pessoa.',
    );
    expect(validarNovaPessoa({ ...base, empresaClienteId: '' })).toBe(
      'Escolha a empresa.',
    );
    expect(validarNovaPessoa({ ...base, cargo: ' ' })).toBe('Informe o cargo.');
    expect(validarNovaPessoa({ ...base, dataAdmissao: '' })).toBe(
      'Informe a data de admissão.',
    );
  });

  it('limita o tamanho do nome e da área', () => {
    expect(validarNovaPessoa({ ...base, nome: 'x'.repeat(121) })).toBe(
      'O nome aceita até 120 caracteres.',
    );
    expect(validarArea('x'.repeat(61))).toBe(
      'A área aceita até 60 caracteres.',
    );
    expect(validarArea('x'.repeat(60))).toBeNull();
  });
});

describe('vazioParaNulo', () => {
  it('converte texto vazio ou só espaço em null', () => {
    expect(vazioParaNulo('   ')).toBeNull();
    expect(vazioParaNulo(' Vendas ')).toBe('Vendas');
  });
});

describe('rotuloVinculo', () => {
  const vinculo = (extra: Partial<VinculoPessoa>): VinculoPessoa => ({
    id: 'v1',
    pessoaId: 'p1',
    empresaClienteId: 'e1',
    cargo: 'Vendedora',
    dataAdmissao: '2026-01-05',
    dataDesligamento: null,
    situacao: 'ATIVO',
    admissaoId: null,
    area: null,
    gestorVinculoId: null,
    ...extra,
  });

  it('mostra ativo ou a data do desligamento', () => {
    expect(rotuloVinculo(vinculo({}))).toBe('Ativo');
    expect(
      rotuloVinculo(
        vinculo({ situacao: 'DESLIGADO', dataDesligamento: '2026-11-30' }),
      ),
    ).toBe('Desligado em 30/11/2026');
  });
});
