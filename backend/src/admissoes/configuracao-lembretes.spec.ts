import { validate } from 'class-validator';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ConfiguracaoLembretesDto } from './configuracao-lembretes.dto';
import { ConfiguracaoLembretesService } from './configuracao-lembretes.service';

const dados = {
  ativo: true,
  canal: 'EMAIL' as const,
  dias: [7, 3, 1],
  repetirACadaDias: 2,
  hora: '09:00',
};

describe('configuração de lembretes de admissão', () => {
  it('valida limites, duplicatas e canal', async () => {
    const valido = Object.assign(new ConfiguracaoLembretesDto(), dados);
    expect(await validate(valido)).toHaveLength(0);
    for (const alteracao of [
      { dias: [1, 1] },
      { dias: [0] },
      { dias: [] },
      { canal: 'SMS' },
      { hora: '19:00' },
      { repetirACadaDias: 31 },
    ]) {
      expect(
        (
          await validate(
            Object.assign(new ConfiguracaoLembretesDto(), dados, alteracao),
          )
        ).length,
      ).toBeGreaterThan(0);
    }
  });

  it('usa contexto do escritório e audita a gravação na mesma transação', async () => {
    const tx = {
      configLembreteAdmissao: { upsert: jest.fn().mockResolvedValue(dados) },
    };
    const run = jest.fn((_id: string, fn: (tx: unknown) => unknown) => fn(tx));
    const registrar = jest.fn().mockResolvedValue(undefined);
    const service = new ConfiguracaoLembretesService(
      { run } as unknown as TenantPrismaService,
      { registrar },
    );
    await expect(
      service.salvar('escritorio', 'usuario', dados),
    ).resolves.toEqual(dados);
    expect(run).toHaveBeenCalledWith('escritorio', expect.any(Function), {
      usuarioId: 'usuario',
    });
    expect(tx.configLembreteAdmissao.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { escritorioId: 'escritorio' } }),
    );
    expect(registrar).toHaveBeenCalledWith(
      tx,
      { escritorioId: 'escritorio', usuarioId: 'usuario' },
      'ALTEROU',
      'ConfigLembreteAdmissao',
    );
  });
});
