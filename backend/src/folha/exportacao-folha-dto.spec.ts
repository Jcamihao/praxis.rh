import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ExportarFolhaDto } from './exportacao-folha-dto';

const EMPRESA = '6f1c2a3e-8b4d-4c5e-9f00-112233445566';
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

function validar(corpo: unknown): Promise<unknown> {
  return pipe.transform(corpo, { type: 'body', metatype: ExportarFolhaDto });
}

describe('ExportarFolhaDto', () => {
  it('aceita empresa uuid e competencia AAAA-MM valida', async () => {
    await expect(
      validar({ empresaClienteId: EMPRESA, competencia: '2026-03' }),
    ).resolves.toMatchObject({ competencia: '2026-03' });
  });

  it.each([
    '2026-13',
    '2026-00',
    '2026-1',
    '26-03',
    '2026/03',
    '2026-03-01',
    '',
  ])('recusa competencia %p', async (competencia) => {
    await expect(
      validar({ empresaClienteId: EMPRESA, competencia }),
    ).rejects.toThrow(BadRequestException);
  });

  it('recusa empresa que nao e uuid', async () => {
    await expect(
      validar({ empresaClienteId: 'nao-e-uuid', competencia: '2026-03' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('recusa campo extra (whitelist): 400', async () => {
    await expect(
      validar({ empresaClienteId: EMPRESA, competencia: '2026-03', nome: 'x' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('recusa corpo sem competencia', async () => {
    await expect(validar({ empresaClienteId: EMPRESA })).rejects.toThrow(
      BadRequestException,
    );
  });
});
