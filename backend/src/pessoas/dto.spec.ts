import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AtualizarPessoaDto,
  AtualizarVinculoDto,
  ListarPessoasDto,
  VencendoDto,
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
  it('null explicito passa nos campos limpaveis (o service limpa a coluna)', async () => {
    expect(
      await erros(AtualizarPessoaDto, {
        cpf: null,
        rg: null,
        nascimento: null,
        endereco: null,
        telefone: null,
      }),
    ).toEqual([]);
  });

  it('null no nome e recusado: nome nao se limpa', async () => {
    const falhas = await erros(AtualizarPessoaDto, { nome: null });
    expect(falhas.length).toBe(1);
    expect(falhas[0].constraints).toMatchObject({ isString: 'nome invalido' });
  });

  it('texto ainda valida: numero no telefone = erro, texto vazio passa no DTO (o service recusa)', async () => {
    expect((await erros(AtualizarPessoaDto, { telefone: 123 })).length).toBe(1);
    expect(await erros(AtualizarPessoaDto, { endereco: '' })).toEqual([]);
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

describe('VencendoDto (GET /pessoas/vencendo?dias=)', () => {
  it('dias ausente usa o padrao (vazio aqui: o controller decide 30)', async () => {
    expect(await erros(VencendoDto, {})).toEqual([]);
  });

  it('dias 1, 30 e 365 sao validos e vem como numero da query', async () => {
    for (const valor of ['1', '30', '365']) {
      expect(await erros(VencendoDto, { dias: valor })).toEqual([]);
    }
    expect(plainToInstance(VencendoDto, { dias: '30' }).dias).toBe(30);
  });

  it('dias 0 e 366 = erro', async () => {
    expect((await erros(VencendoDto, { dias: '0' })).length).toBe(1);
    expect((await erros(VencendoDto, { dias: '366' })).length).toBe(1);
  });

  it('dias texto, decimal ou vazio = erro', async () => {
    expect((await erros(VencendoDto, { dias: 'abc' })).length).toBe(1);
    expect((await erros(VencendoDto, { dias: '30.5' })).length).toBe(1);
    expect((await erros(VencendoDto, { dias: '' })).length).toBe(1);
  });
});

describe('VencendoDto: formatos da query (dias)', () => {
  it('"1e2", " 30" e texto com espaco = erro (so digitos puros)', async () => {
    expect((await erros(VencendoDto, { dias: '1e2' })).length).toBe(1);
    expect((await erros(VencendoDto, { dias: ' 30' })).length).toBe(1);
  });

  it('"007" e digitos puros: vale 7', async () => {
    expect(await erros(VencendoDto, { dias: '007' })).toEqual([]);
    expect(plainToInstance(VencendoDto, { dias: '007' }).dias).toBe(7);
  });

  it('dias repetido (array, ?dias=1&dias=2) = erro', async () => {
    expect((await erros(VencendoDto, { dias: ['1', '2'] })).length).toBe(1);
  });
});

describe('AtualizarVinculoDto: justa causa (item 9)', () => {
  it('justaCausa booleano e motivoJustaCausa texto passam', async () => {
    expect(
      await erros(AtualizarVinculoDto, {
        dataDesligamento: '2026-09-15',
        justaCausa: true,
        motivoJustaCausa: 'motivo valido',
      }),
    ).toEqual([]);
  });

  it('justaCausa que nao e booleano = erro', async () => {
    expect(
      (
        await erros(AtualizarVinculoDto, {
          dataDesligamento: '2026-09-15',
          justaCausa: 'sim',
        })
      ).length,
    ).toBe(1);
  });

  it('motivoJustaCausa que nao e texto = erro', async () => {
    expect(
      (
        await erros(AtualizarVinculoDto, {
          dataDesligamento: '2026-09-15',
          motivoJustaCausa: 123,
        })
      ).length,
    ).toBe(1);
  });
});
