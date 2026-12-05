import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AtualizarLembreteDto,
  CriarLembreteDto,
  ListarLembretesDto,
} from './dto';

const UUID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

async function erros<T extends object>(
  classe: new () => T,
  corpo: Record<string, unknown>,
): Promise<number> {
  return (await validate(plainToInstance(classe, corpo))).length;
}

describe('CriarLembreteDto', () => {
  it('titulo com espacos nas pontas e aceito; venceEm no formato', async () => {
    expect(
      await erros(CriarLembreteDto, {
        titulo: `   ${'x'.repeat(120)}   `,
        venceEm: '2026-12-04',
      }),
    ).toBe(0);
  });

  it('so espacos no titulo falha', async () => {
    expect(
      await erros(CriarLembreteDto, { titulo: '   ', venceEm: '2026-12-04' }),
    ).toBeGreaterThan(0);
  });

  it('121 caracteres falha', async () => {
    expect(
      await erros(CriarLembreteDto, {
        titulo: 'x'.repeat(121),
        venceEm: '2026-12-04',
      }),
    ).toBeGreaterThan(0);
  });

  it('venceEm fora do formato falha; admissaoId que nao e uuid falha', async () => {
    expect(
      await erros(CriarLembreteDto, { titulo: 'ok', venceEm: '04/12/2026' }),
    ).toBeGreaterThan(0);
    expect(
      await erros(CriarLembreteDto, {
        titulo: 'ok',
        venceEm: '2026-12-04',
        admissaoId: 'nao-e-uuid',
      }),
    ).toBeGreaterThan(0);
  });

  it('admissaoId uuid e opcional', async () => {
    expect(
      await erros(CriarLembreteDto, {
        titulo: 'ok',
        venceEm: '2026-12-04',
        admissaoId: UUID,
      }),
    ).toBe(0);
  });
});

describe('AtualizarLembreteDto', () => {
  it('corpo vazio passa aqui (quem recusa e o service)', async () => {
    expect(await erros(AtualizarLembreteDto, {})).toBe(0);
  });

  it('titulo null falha: null nao e ausencia', async () => {
    expect(await erros(AtualizarLembreteDto, { titulo: null })).toBeGreaterThan(
      0,
    );
  });

  it('venceEm no formato passa; fora do formato falha', async () => {
    expect(await erros(AtualizarLembreteDto, { venceEm: '2026-12-10' })).toBe(
      0,
    );
    expect(
      await erros(AtualizarLembreteDto, { venceEm: 'amanha' }),
    ).toBeGreaterThan(0);
  });
});

describe('ListarLembretesDto', () => {
  it('situacao fora da lista falha; ate no formato passa', async () => {
    expect(await erros(ListarLembretesDto, { situacao: 'XX' })).toBeGreaterThan(
      0,
    );
    expect(
      await erros(ListarLembretesDto, { situacao: 'TODOS', ate: '2026-12-31' }),
    ).toBe(0);
  });
});
