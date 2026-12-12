import { randomBytes, randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { AusenciasService } from './ausencias.service';
import {
  auditarLeituraDeTexto,
  cifrarEspecie,
  decifrarEspecie,
} from './ausencia-base';
import { aadDaEspecie } from './campos';

const MASTER = randomBytes(32).toString('hex');
const ESC = randomUUID();
const OUTRO_ESC = randomUUID();
const ID = randomUUID();
const OUTRO_ID = randomUUID();

function cripto(): CriptografiaService {
  delete process.env.PRAXIS_RH_MASTER_KEYS;
  delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
  process.env.PRAXIS_RH_MASTER_KEY = MASTER;
  return new CriptografiaService();
}

describe('especie do afastamento cifrada (LGPD)', () => {
  it('ida e volta com o mesmo escritorio e id; o valor no banco nao e a especie em claro', () => {
    const c = cripto();
    const valor = cifrarEspecie(c, ESC, ID, 'AUXILIO_DOENCA');
    expect(valor).not.toContain('AUXILIO_DOENCA');
    expect(valor.startsWith('v1.')).toBe(true);
    expect(decifrarEspecie(c, ESC, { id: ID, especie: valor } as never)).toBe(
      'AUXILIO_DOENCA',
    );
  });

  it('AAD errado (id de outra ausencia) nao decifra', () => {
    const c = cripto();
    const valor = cifrarEspecie(c, ESC, ID, 'MATERNIDADE');
    expect(() =>
      decifrarEspecie(c, ESC, { id: OUTRO_ID, especie: valor } as never),
    ).toThrow('falha ao decifrar');
  });

  it('outro escritorio nao decifra o mesmo valor', () => {
    const c = cripto();
    const valor = cifrarEspecie(c, ESC, ID, 'OUTRA');
    expect(() =>
      decifrarEspecie(c, OUTRO_ESC, { id: ID, especie: valor } as never),
    ).toThrow('falha ao decifrar');
  });

  it('a coluna da especie tem AAD proprio, diferente do da observacao', () => {
    expect(aadDaEspecie(ID, ESC)).toBe(`Ausencia|especie|${ID}|${ESC}`);
  });

  it('leitura de especie gera LEU; sem especie nem observacao nao gera', async () => {
    const registrar = jest.fn();
    const auditoria = { registrar } as unknown as AuditoriaService;
    const tx = {} as never;
    const ator = { escritorioId: ESC, usuarioId: 'usuario' };
    await auditarLeituraDeTexto(auditoria, tx, ator, [
      { observacao: null, especie: 'AUXILIO_DOENCA' },
    ]);
    expect(registrar).toHaveBeenCalledTimes(1);
    await auditarLeituraDeTexto(auditoria, tx, ator, [
      { observacao: null, especie: null },
    ]);
    expect(registrar).toHaveBeenCalledTimes(1);
  });
});

describe('trava de competencia fechada no PATCH de abono e especie', () => {
  function servicoComCompetencias(fechadas: { ano: number; mes: number }[]) {
    const tx = {
      vinculo: {
        findFirst: jest.fn().mockResolvedValue({ empresaClienteId: 'empresa' }),
      },
      competenciaFolha: { findMany: jest.fn().mockResolvedValue(fechadas) },
    };
    const service = new AusenciasService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const trava = (
      service as unknown as {
        exigirCompetenciaNaoFechada: (
          tx: unknown,
          escritorioId: string,
          vinculoId: string,
          inicio: string,
          fim: string,
        ) => Promise<void>;
      }
    ).exigirCompetenciaNaoFechada.bind(service);
    return { tx, trava };
  }

  it('periodo cruza competencia FECHADA: 409 com texto estavel', async () => {
    const { tx, trava } = servicoComCompetencias([{ ano: 2026, mes: 4 }]);
    await expect(
      trava(tx, ESC, ID, '2026-03-28', '2026-04-02'),
    ).rejects.toThrow(ConflictException);
  });

  it('periodo fora de competencia fechada: passa', async () => {
    const { tx, trava } = servicoComCompetencias([{ ano: 2026, mes: 3 }]);
    await expect(
      trava(tx, ESC, ID, '2026-04-01', '2026-04-30'),
    ).resolves.toBeUndefined();
  });
});
