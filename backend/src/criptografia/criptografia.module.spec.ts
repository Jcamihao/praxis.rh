import { Test } from '@nestjs/testing';
import { CriptografiaModule } from './criptografia.module';
import { CriptografiaService } from './criptografia.service';

// Integracao leve: compila so o CriptografiaModule (sem banco).
describe('CriptografiaModule no boot', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('sobe com PRAXIS_RH_MASTER_KEY valida e injeta o service', async () => {
    process.env.PRAXIS_RH_MASTER_KEY = '0123456789abcdef'.repeat(4);
    delete process.env.PRAXIS_RH_MASTER_KEYS;
    delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
    const mod = await Test.createTestingModule({
      imports: [CriptografiaModule],
    }).compile();
    const c = mod.get(CriptografiaService);
    expect(c.decifrar('esc', c.cifrar('esc', 'oi', 'T|c|1'), 'T|c|1')).toBe(
      'oi',
    );
    await mod.close();
  });

  it('falha no boot com a chave de exemplo antiga (64 zeros) sem ecoar', async () => {
    process.env.PRAXIS_RH_MASTER_KEY = '0'.repeat(64);
    delete process.env.PRAXIS_RH_MASTER_KEYS;
    let erro: Error | undefined;
    try {
      await Test.createTestingModule({
        imports: [CriptografiaModule],
      }).compile();
    } catch (e) {
      erro = e as Error;
    }
    expect(erro?.message).toMatch(/PRAXIS_RH_MASTER_KEY/);
    expect(erro?.message).not.toContain('0'.repeat(64));
  });

  it('falha no boot sem PRAXIS_RH_MASTER_KEY', async () => {
    delete process.env.PRAXIS_RH_MASTER_KEY;
    delete process.env.PRAXIS_RH_MASTER_KEYS;
    await expect(
      Test.createTestingModule({ imports: [CriptografiaModule] }).compile(),
    ).rejects.toThrow(/PRAXIS_RH_MASTER_KEY/);
  });
});
