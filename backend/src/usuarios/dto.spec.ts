import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AlterarUsuarioDto, CriarUsuarioDto } from './dto';

const base = {
  nome: 'Ana Silva',
  email: '  Ana@Escritorio.TEST ',
  papel: 'ANALISTA',
};

async function propriedadesComErro(
  corpo: Record<string, unknown>,
  classe: new () => object = CriarUsuarioDto,
) {
  const dto = plainToInstance(classe, corpo);
  const erros = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return erros.map((e) => e.property);
}

describe('CriarUsuarioDto', () => {
  it('aceita e normaliza o e-mail', async () => {
    const dto = plainToInstance(CriarUsuarioDto, base);
    expect(await validate(dto)).toEqual([]);
    expect(dto.email).toBe('ana@escritorio.test');
  });

  it('rejeita propriedade extra', async () => {
    expect(await propriedadesComErro({ ...base, escritorioId: 'x' })).toContain(
      'escritorioId',
    );
  });

  it('rejeita e-mail invalido', async () => {
    expect(
      await propriedadesComErro({ ...base, email: 'nao-e-email' }),
    ).toEqual(['email']);
  });

  it('rejeita papel fora de ADMIN e ANALISTA', async () => {
    expect(await propriedadesComErro({ ...base, papel: 'ROOT' })).toEqual([
      'papel',
    ]);
  });

  it('rejeita nome vazio, longo ou com caractere de controle', async () => {
    expect(await propriedadesComErro({ ...base, nome: '   ' })).toEqual([
      'nome',
    ]);
    expect(
      await propriedadesComErro({ ...base, nome: 'a'.repeat(121) }),
    ).toEqual(['nome']);
    expect(await propriedadesComErro({ ...base, nome: 'Ana\x07' })).toEqual([
      'nome',
    ]);
  });
});

describe('AlterarUsuarioDto', () => {
  it('aceita papel, desativacao ou os dois', async () => {
    expect(
      await propriedadesComErro({ papel: 'ADMIN' }, AlterarUsuarioDto),
    ).toEqual([]);
    expect(
      await propriedadesComErro({ ativo: false }, AlterarUsuarioDto),
    ).toEqual([]);
  });

  it('rejeita papel fora de ADMIN e ANALISTA', async () => {
    expect(
      await propriedadesComErro({ papel: 'ROOT' }, AlterarUsuarioDto),
    ).toEqual(['papel']);
  });

  it('nao aceita reativar (ativo true)', async () => {
    expect(
      await propriedadesComErro({ ativo: true }, AlterarUsuarioDto),
    ).toEqual(['ativo']);
  });

  it.each([{ papel: null }, { ativo: null }, { papel: null, ativo: false }])(
    'rejeita null explicito (%j)',
    async (corpo) => {
      expect(
        (await propriedadesComErro(corpo, AlterarUsuarioDto)).length,
      ).toBeGreaterThan(0);
    },
  );

  it('rejeita campo extra (nome)', async () => {
    expect(
      await propriedadesComErro({ nome: 'X' }, AlterarUsuarioDto),
    ).toContain('nome');
  });
});

describe('modulos do usuario no DTO', () => {
  it('aceita ausente, lista vazia e lista valida', async () => {
    expect(await propriedadesComErro({ ...base })).toEqual([]);
    expect(await propriedadesComErro({ ...base, modulos: [] })).toEqual([]);
    expect(
      await propriedadesComErro({ ...base, modulos: ['FOLHA', 'PONTO'] }),
    ).toEqual([]);
  });

  it('rejeita null, modulo desconhecido, duplicata e mais de 6 itens', async () => {
    expect(await propriedadesComErro({ ...base, modulos: null })).toEqual([
      'modulos',
    ]);
    expect(await propriedadesComErro({ ...base, modulos: ['XPTO'] })).toEqual([
      'modulos',
    ]);
    expect(
      await propriedadesComErro({ ...base, modulos: ['FOLHA', 'FOLHA'] }),
    ).toEqual(['modulos']);
    expect(
      await propriedadesComErro({
        ...base,
        modulos: [
          'PESSOAS',
          'ADMISSAO',
          'FERIAS',
          'PONTO',
          'FOLHA',
          'DP',
          'PESSOAS',
        ],
      }),
    ).toEqual(['modulos']);
  });

  it('PATCH aceita modulos sozinho', async () => {
    expect(
      await propriedadesComErro({ modulos: ['PONTO'] }, AlterarUsuarioDto),
    ).toEqual([]);
    expect(
      await propriedadesComErro({ modulos: null }, AlterarUsuarioDto),
    ).toEqual(['modulos']);
  });
});
