import { CriptografiaService } from '../criptografia/criptografia.service';
import {
  cifrarEmailPessoa,
  ehEmailEmClaro,
  lerEmailPessoa,
} from './email-pessoa';

const ESCRITORIO = '11111111-1111-4111-8111-111111111111';
const PESSOA = '44444444-4444-4444-8444-444444444444';
const OUTRA_PESSOA = '55555555-5555-4555-8555-555555555555';
const EMAIL = 'maria.exemplo@exemplo.test';

describe('e-mail da pessoa cifrado (email-pessoa)', () => {
  const original = { ...process.env };
  let cripto: CriptografiaService;

  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = '0123456789abcdef'.repeat(4);
    delete process.env.PRAXIS_RH_MASTER_KEYS;
    delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
    cripto = new CriptografiaService();
  });

  afterAll(() => {
    process.env = original;
  });

  it('cifra: o valor gravado nao tem @ nem o e-mail em claro', () => {
    const cifrado = cifrarEmailPessoa(cripto, ESCRITORIO, PESSOA, EMAIL);
    expect(cifrado).not.toContain('@');
    expect(cifrado).not.toContain('exemplo');
    expect(cifrado.startsWith('v1.')).toBe(true);
  });

  it('le de volta o mesmo e-mail com o mesmo id e escritorio', () => {
    const cifrado = cifrarEmailPessoa(cripto, ESCRITORIO, PESSOA, EMAIL);
    expect(lerEmailPessoa(cripto, ESCRITORIO, PESSOA, cifrado)).toBe(EMAIL);
  });

  it('legado em claro (com @) devolve como esta', () => {
    expect(lerEmailPessoa(cripto, ESCRITORIO, PESSOA, EMAIL)).toBe(EMAIL);
  });

  it('nulo devolve nulo', () => {
    expect(lerEmailPessoa(cripto, ESCRITORIO, PESSOA, null)).toBeNull();
  });

  it('valor cifrado copiado para outra pessoa nao decifra', () => {
    const cifrado = cifrarEmailPessoa(cripto, ESCRITORIO, PESSOA, EMAIL);
    expect(() =>
      lerEmailPessoa(cripto, ESCRITORIO, OUTRA_PESSOA, cifrado),
    ).toThrow();
  });

  it('valor cifrado lido em outro escritorio nao decifra', () => {
    const cifrado = cifrarEmailPessoa(cripto, ESCRITORIO, PESSOA, EMAIL);
    expect(() =>
      lerEmailPessoa(
        cripto,
        '22222222-2222-4222-8222-222222222222',
        PESSOA,
        cifrado,
      ),
    ).toThrow();
  });

  it('ehEmailEmClaro reconhece o legado pelo @', () => {
    expect(ehEmailEmClaro(EMAIL)).toBe(true);
    expect(
      ehEmailEmClaro(cifrarEmailPessoa(cripto, ESCRITORIO, PESSOA, EMAIL)),
    ).toBe(false);
  });
});
