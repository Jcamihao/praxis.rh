import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  BuscarAdmissoesDto,
  ConferirDocumentoDto,
  CriarAdmissaoDto,
  DefinirValidadeDto,
} from './dto';

async function errosDoTermo(termo: string): Promise<number> {
  const dto = plainToInstance(BuscarAdmissoesDto, { termo });
  return (await validate(dto)).length;
}

async function errosDoEmail(email: unknown): Promise<string[]> {
  const dto = plainToInstance(CriarAdmissaoDto, {
    empresaClienteId: randomUUID(),
    pessoaId: randomUUID(),
    cargo: 'Auxiliar',
    dataInicio: '2026-12-15',
    email,
  });
  return (await validate(dto)).map((e) => e.property);
}

describe('CriarAdmissaoDto.email (mensageria M2)', () => {
  it('ausente ou com espacos ao redor (aparado) passa', async () => {
    expect(await errosDoEmail(undefined)).toEqual([]);
    expect(await errosDoEmail('  maria@exemplo.com  ')).toEqual([]);
  });

  it('nao-e-mail: 400 com mensagem fixa', async () => {
    expect(await errosDoEmail('sem-arroba')).toEqual(['email']);
  });

  it('acima de 120 caracteres: 400', async () => {
    expect(await errosDoEmail(`${'a'.repeat(110)}@x.com`)).toContain('email');
  });
});

describe('BuscarAdmissoesDto.termo', () => {
  it('120 caracteres com espacos nas pontas passa: os espacos saem antes do limite', async () => {
    expect(await errosDoTermo(`     ${'x'.repeat(120)}     `)).toBe(0);
  });

  it('121 caracteres sem espacos falha', async () => {
    expect(await errosDoTermo('x'.repeat(121))).toBeGreaterThan(0);
  });

  it('termo vazio e valido', async () => {
    expect(await errosDoTermo('')).toBe(0);
  });
});

describe('ConferirDocumentoDto.validade', () => {
  const erros = async (corpo: object) =>
    (await validate(plainToInstance(ConferirDocumentoDto, corpo))).length;

  it('AAAA-MM-DD, null e ausente passam', async () => {
    expect(await erros({ validade: '2027-06-30' })).toBe(0);
    expect(await erros({ validade: null })).toBe(0);
    expect(await erros({})).toBe(0);
  });

  it('formato que nao e AAAA-MM-DD (dd/mm/aaaa) = erro no DTO, antes do servico', async () => {
    expect(await erros({ validade: '30/06/2027' })).toBe(1);
  });
});

describe('DefinirValidadeDto: chave validade obrigatoria', () => {
  const erros = async (corpo: object) =>
    (await validate(plainToInstance(DefinirValidadeDto, corpo))).length;

  it('ausente = erro; null = ok (limpa); AAAA-MM-DD = ok', async () => {
    expect(await erros({})).toBeGreaterThan(0);
    expect(await erros({ validade: null })).toBe(0);
    expect(await erros({ validade: '2027-06-30' })).toBe(0);
  });

  it('dd/mm/aaaa = erro', async () => {
    expect(await erros({ validade: '30/06/2027' })).toBeGreaterThan(0);
  });
});

describe('DefinirValidadeDto: tipo errado = 400', () => {
  const erros = async (corpo: object) =>
    (await validate(plainToInstance(DefinirValidadeDto, corpo))).length;

  it.each([42, '', ['2027-06-30'], { ano: 2027 }, true])(
    'validade %p = erro',
    async (valor) => {
      expect(await erros({ validade: valor })).toBeGreaterThan(0);
    },
  );
});
