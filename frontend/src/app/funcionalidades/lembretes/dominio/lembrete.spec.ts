import { describe, expect, it } from 'vitest';
import {
  agruparLembretes,
  brParaIso,
  dataPorExtenso,
  isoParaBr,
  mascararData,
  rotuloData,
  tomDe,
  validarLembrete,
  type Lembrete,
} from './lembrete';

const lembrete = (extra: Partial<Lembrete>): Lembrete => ({
  id: 'l1',
  titulo: 'Cobrar RG',
  venceEm: '2026-12-05',
  admissaoId: null,
  situacao: 'ABERTO',
  atrasado: false,
  diasAteVencer: 0,
  criadoEm: '2026-12-01T10:00:00.000Z',
  concluidoEm: null,
  ...extra,
});

describe('agruparLembretes', () => {
  it('separa atrasados, hoje, próximos e concluídos sem recalcular datas', () => {
    const grupos = agruparLembretes(
      [
        lembrete({ id: 'a', atrasado: true, diasAteVencer: -2 }),
        lembrete({ id: 'b', diasAteVencer: 0 }),
        lembrete({ id: 'c', diasAteVencer: 3 }),
      ],
      [
        lembrete({
          id: 'd',
          situacao: 'CONCLUIDO',
          concluidoEm: '2026-12-04T10:00:00.000Z',
        }),
      ],
    );
    expect(grupos.atrasados.map((l) => l.id)).toEqual(['a']);
    expect(grupos.hoje.map((l) => l.id)).toEqual(['b']);
    expect(grupos.proximos.map((l) => l.id)).toEqual(['c']);
    expect(grupos.concluidos.map((l) => l.id)).toEqual(['d']);
  });
});

describe('rotuloData e tomDe', () => {
  it('atrasado conta dias; hoje; depois dia da semana e dia/mês', () => {
    const atrasado = lembrete({ atrasado: true, diasAteVencer: -2 });
    expect(rotuloData(atrasado)).toBe('Atrasado há 2 dias');
    expect(tomDe(atrasado)).toBe('atrasado');
    expect(rotuloData(lembrete({ atrasado: true, diasAteVencer: -1 }))).toBe(
      'Atrasado há 1 dia',
    );
    const hoje = lembrete({ diasAteVencer: 0 });
    expect(rotuloData(hoje)).toBe('Hoje');
    expect(tomDe(hoje)).toBe('hoje');
    const proximo = lembrete({ diasAteVencer: 4, venceEm: '2026-12-09' });
    expect(rotuloData(proximo)).toBe('Qua, 09/12');
    expect(tomDe(proximo)).toBe('proximo');
  });

  it('concluído mostra a data e tom próprio', () => {
    const feito = lembrete({
      situacao: 'CONCLUIDO',
      venceEm: '2026-12-03',
      concluidoEm: '2026-12-04T10:00:00.000Z',
    });
    expect(rotuloData(feito)).toBe('Qui, 03/12');
    expect(tomDe(feito)).toBe('concluido');
  });
});

describe('datas dd/mm/aaaa', () => {
  it('máscara, conversões e dia inexistente', () => {
    expect(mascararData('10122026x')).toBe('10/12/2026');
    expect(mascararData('101')).toBe('10/1');
    expect(brParaIso('10/12/2026')).toBe('2026-12-10');
    expect(brParaIso('31/02/2026')).toBeNull();
    expect(brParaIso('10/12')).toBeNull();
    expect(isoParaBr('2026-12-10')).toBe('10/12/2026');
    expect(isoParaBr('')).toBe('');
  });

  it('data por extenso do subtítulo de hoje', () => {
    expect(dataPorExtenso('2026-12-03')).toBe('Quinta, 3 de dezembro.');
  });
});

describe('validarLembrete', () => {
  it('recusa título vazio, longo demais, data ausente e inválida', () => {
    expect(validarLembrete('   ', '05/12/2026').titulo).toBe(
      'Escreva o lembrete.',
    );
    expect(validarLembrete('x'.repeat(121), '05/12/2026').titulo).toBe(
      'Use até 120 caracteres.',
    );
    expect(validarLembrete('Ligar', '').data).toBe('Informe a data.');
    expect(validarLembrete('Ligar', '32/01/2026').data).toBe(
      'Data inválida. Use dd/mm/aaaa.',
    );
  });

  it('aceita título de 120 caracteres e data válida', () => {
    expect(validarLembrete('x'.repeat(120), '05/12/2026')).toEqual({});
  });
});
