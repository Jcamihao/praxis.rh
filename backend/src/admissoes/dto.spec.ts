import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BuscarAdmissoesDto } from './dto';

async function errosDoTermo(termo: string): Promise<number> {
  const dto = plainToInstance(BuscarAdmissoesDto, { termo });
  return (await validate(dto)).length;
}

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
