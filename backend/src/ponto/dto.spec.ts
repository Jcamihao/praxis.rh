import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AjusteBancoDto,
  FeriadoDto,
  GravarMarcacaoDto,
  JornadaDto,
} from './dto';

const erros = async (cls: new () => object, corpo: Record<string, unknown>) =>
  (await validate(plainToInstance(cls, corpo)))
    .map((e) => Object.values(e.constraints ?? {}))
    .flat();

describe('DTO do ponto', () => {
  it('marcacao: hora fora da faixa e recusada; saida nula e aceita (dia em aberto)', async () => {
    expect(await erros(GravarMarcacaoDto, { entrada: '24:00' })).toContain(
      'entrada invalida',
    );
    expect(
      await erros(GravarMarcacaoDto, { entrada: '09:00', saida: null }),
    ).toEqual([]);
  });

  it('marcacao: observacao acima de 300 e recusada', async () => {
    expect(
      await erros(GravarMarcacaoDto, {
        entrada: '09:00',
        observacao: 'x'.repeat(301),
      }),
    ).toContain('observacao deve ter ate 300 caracteres');
  });

  it('jornada: faixa de 60 a 720 e dias de 0 a 6', async () => {
    const ok = {
      entradaPrevista: '09:00',
      jornadaDiariaMin: 480,
      diasUteis: [1, 2, 3, 4, 5],
    };
    expect(await erros(JornadaDto, ok)).toEqual([]);
    expect(await erros(JornadaDto, { ...ok, jornadaDiariaMin: 721 })).toContain(
      'jornada fora da faixa',
    );
    expect(await erros(JornadaDto, { ...ok, diasUteis: [7] })).toContain(
      'diasUteis invalido',
    );
    expect(await erros(JornadaDto, { ...ok, diasUteis: [] })).toContain(
      'diasUteis invalido',
    );
  });

  it('ajuste de banco: zero e recusado; limite de 720 nos dois sinais; motivo de 1 a 200', async () => {
    const ok = { dia: '2026-12-04', minutos: -30, motivo: 'compensacao' };
    expect(await erros(AjusteBancoDto, ok)).toEqual([]);
    expect(await erros(AjusteBancoDto, { ...ok, minutos: 0 })).toContain(
      'minutos invalido',
    );
    expect(await erros(AjusteBancoDto, { ...ok, minutos: 721 })).toContain(
      'minutos invalido',
    );
    expect(await erros(AjusteBancoDto, { ...ok, motivo: '   ' })).toContain(
      'motivo deve ter de 1 a 200 caracteres',
    );
  });

  it('feriado: nome vazio e recusado e data em formato errado tambem', async () => {
    expect(
      await erros(FeriadoDto, { dia: '2026-12-25', nome: '  ' }),
    ).toContain('nome deve ter de 1 a 80 caracteres');
    expect(
      await erros(FeriadoDto, { dia: '25/12/2026', nome: 'Natal' }),
    ).toContain('dia invalido');
  });
});
