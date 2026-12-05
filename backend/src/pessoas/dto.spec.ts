import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AtualizarPessoaDto,
  AtualizarVinculoDto,
  ListarPessoasDto,
} from './dto';

const UUID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

async function erros(classe: new () => object, corpo: object) {
  const instancia = plainToInstance(classe, corpo);
  return validate(instancia, { whitelist: true, forbidNonWhitelisted: true });
}

describe('ListarPessoasDto', () => {
  it('pagina vem como texto da query e vira numero', async () => {
    const dto = plainToInstance(ListarPessoasDto, { pagina: '2' });
    expect(dto.pagina).toBe(2);
    expect(await erros(ListarPessoasDto, { pagina: '2' })).toEqual([]);
  });

  it('pagina zero, texto ou negativa = erro', async () => {
    expect((await erros(ListarPessoasDto, { pagina: '0' })).length).toBe(1);
    expect((await erros(ListarPessoasDto, { pagina: 'abc' })).length).toBe(1);
    expect((await erros(ListarPessoasDto, { pagina: '-1' })).length).toBe(1);
  });

  it('situacao fora da lista e empresaClienteId que nao e UUID = erro', async () => {
    expect((await erros(ListarPessoasDto, { situacao: 'X' })).length).toBe(1);
    expect(
      (await erros(ListarPessoasDto, { empresaClienteId: 'nao-uuid' })).length,
    ).toBe(1);
  });

  it('campo a mais e recusado', async () => {
    expect((await erros(ListarPessoasDto, { escritorioId: UUID })).length).toBe(
      1,
    );
  });
});

describe('AtualizarPessoaDto', () => {
  it('campo null e recusado (so ausente pode ficar de fora)', async () => {
    expect((await erros(AtualizarPessoaDto, { telefone: null })).length).toBe(
      1,
    );
  });

  it('um campo valido passa', async () => {
    expect(await erros(AtualizarPessoaDto, { nome: 'Ana' })).toEqual([]);
  });
});

describe('AtualizarVinculoDto', () => {
  it('dataDesligamento null (reativar) passa', async () => {
    expect(
      await erros(AtualizarVinculoDto, { dataDesligamento: null }),
    ).toEqual([]);
  });

  it('dataDesligamento em formato errado = erro', async () => {
    expect(
      (await erros(AtualizarVinculoDto, { dataDesligamento: '04/12/2026' }))
        .length,
    ).toBe(1);
  });
});
