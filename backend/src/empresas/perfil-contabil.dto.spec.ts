import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PerfilContabilDto } from './perfil-contabil.dto';
import { normalizarFap } from './perfil-contabil.regras';

async function errosDe(corpo: object): Promise<string[]> {
  const erros = await validate(plainToInstance(PerfilContabilDto, corpo), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return erros.map((e) => e.property);
}

const UUID = '6f1c2b3a-4d5e-4f60-8a71-92b3c4d5e6f7';

describe('PerfilContabilDto', () => {
  it('aceita cada campo sozinho', async () => {
    expect(await errosDe({ regimeTributario: 'OUTRO' })).toEqual([]);
    expect(await errosDe({ grauRisco: 3 })).toEqual([]);
    expect(await errosDe({ fap: '1.2345' })).toEqual([]);
    expect(await errosDe({ convencaoPadraoId: UUID })).toEqual([]);
  });

  it('aceita fap como numero e como texto', async () => {
    expect(await errosDe({ fap: 1.2345 })).toEqual([]);
    expect(await errosDe({ fap: '0.5' })).toEqual([]);
  });

  it('aceita null em todos os campos (limpa)', async () => {
    expect(
      await errosDe({
        regimeTributario: null,
        grauRisco: null,
        fap: null,
        convencaoPadraoId: null,
      }),
    ).toEqual([]);
  });

  it.each([0, 4, '2', 2.5])('recusa grauRisco %p', async (valor) => {
    expect(await errosDe({ grauRisco: valor })).toEqual(['grauRisco']);
  });

  it.each(['1.23456', 1.23456, '0.4999', '2.0001', '5'])(
    'recusa fap %p',
    async (valor) => {
      expect(await errosDe({ fap: valor })).toEqual(['fap']);
    },
  );

  it.each(['LUCRO_REAL', 'simples', ''])('recusa regime %p', async (valor) => {
    expect(await errosDe({ regimeTributario: valor })).toEqual([
      'regimeTributario',
    ]);
  });

  it('recusa convencaoPadraoId que nao e uuid', async () => {
    expect(await errosDe({ convencaoPadraoId: 'abc' })).toEqual([
      'convencaoPadraoId',
    ]);
  });

  it('campo fora da lista (whitelist) e o unico erro', async () => {
    expect(await errosDe({ nome: 'x', grauRisco: 1 })).toEqual(['nome']);
  });

  it('todo fap aceito pelo DTO normaliza sem erro (invariante do service)', async () => {
    for (const valor of ['0.5', 2, '01.5', '2.0000', 1.2345]) {
      expect(await errosDe({ fap: valor })).toEqual([]);
      expect(normalizarFap(valor)).not.toBeNull();
    }
  });
});
