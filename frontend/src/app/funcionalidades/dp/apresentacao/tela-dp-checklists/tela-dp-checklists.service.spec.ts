/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  ListarChecklistsUseCase,
  MarcarPassoChecklistUseCase,
} from '../../aplicacao/checklists.use-cases';
import { NomesDasAdmissoes } from '../../aplicacao/nomes-das-admissoes';
import type { ChecklistDto, PassoChecklistDto } from '../../dominio/checklist';
import { FluxoChecklists } from '../fluxo-checklists';
import { TelaDpChecklistsService } from './tela-dp-checklists.service';

const passo = (codigo: string, extra: Partial<PassoChecklistDto> = {}) => ({
  codigo,
  titulo: codigo,
  alvoEm: '2026-12-20',
  papel: 'ANALISTA' as const,
  feitoEm: null,
  feitoPorId: null,
  vencido: false,
  ...extra,
});

const checklist = (
  id: string,
  eventoId: string,
  passos: PassoChecklistDto[],
): ChecklistDto => ({
  id,
  evento: 'ADMISSAO',
  eventoId,
  empresaClienteId: 'e1',
  passos,
});

describe('TelaDpChecklistsService', () => {
  const listar = vi.fn();
  const marcar = vi.fn();
  let nomes: ReturnType<typeof vi.fn>;

  function servico(admin = true): TelaDpChecklistsService {
    TestBed.configureTestingModule({
      providers: [
        FluxoChecklists,
        TelaDpChecklistsService,
        { provide: ListarChecklistsUseCase, useValue: { executar: listar } },
        {
          provide: MarcarPassoChecklistUseCase,
          useValue: { executar: marcar },
        },
        { provide: NomesDasAdmissoes, useValue: { carregar: nomes } },
        { provide: SessaoStore, useValue: { ehAdmin: () => admin } },
      ],
    });
    return TestBed.inject(TelaDpChecklistsService);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    listar.mockReset();
    marcar.mockReset();
    listar.mockResolvedValue({
      itens: [
        checklist('c1', 'a1', [passo('A'), passo('B')]),
        checklist('c2', 'a2', [passo('A', { alvoEm: '2026-12-08' })]),
        checklist('c3', 'a3', [
          passo('A', { feitoEm: '2026-12-10T10:00:00Z' }),
        ]),
      ],
      ilegiveis: 0,
    });
    nomes = vi.fn(
      async () =>
        new Map([
          [
            'a1',
            { pessoaNome: 'Patrícia', cargo: 'Analista', empresaNome: 'Acme' },
          ],
          [
            'a2',
            { pessoaNome: 'Otávio', cargo: 'Auxiliar', empresaNome: 'Acme' },
          ],
          [
            'a3',
            { pessoaNome: 'Larissa', cargo: 'Gerente', empresaNome: 'Acme' },
          ],
        ]),
    );
  });

  afterEach(() => vi.useRealTimers());

  it('cartões com nome e cargo da pessoa, atrasados primeiro', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.linhas().map((l) => l.nome)).toEqual([
      'Otávio',
      'Larissa',
      'Patrícia',
    ]);
    expect(s.linhas()[0]).toMatchObject({
      subtitulo: 'Auxiliar · Acme',
      atrasados: 1,
    });
    expect(s.estatisticas().map((e) => e.valor)).toEqual(['3', '1']);
    expect(s.semNomes()).toBe(false);
  });

  it('"Só atrasados" filtra e o vazio do filtro não esconde o total', async () => {
    const s = servico();
    await s.iniciar();
    s.alternarAtrasados();
    expect(s.linhas().map((l) => l.nome)).toEqual(['Otávio']);
    expect(s.total()).toBe(3);
  });

  it('sem os nomes a lista continua, com "Pessoa", e avisa', async () => {
    nomes.mockRejectedValue(new Error('falha'));
    const s = servico();
    await s.iniciar();
    expect(s.semNomes()).toBe(true);
    expect(s.linhas()[0]?.nome).toBe('Pessoa');
  });

  it('marcar entra o recibo sem recarregar', async () => {
    marcar.mockResolvedValue(passo('A', { feitoEm: '2026-12-14T10:00:00Z' }));
    const s = servico();
    await s.iniciar();
    await s.marcar({ checklistId: 'c1', codigo: 'A', feito: true });
    const cartao = s.linhas().find((l) => l.checklist.id === 'c1');
    expect(cartao?.checklist.passos[0]?.feitoEm).toBe('2026-12-14T10:00:00Z');
    expect(s.confirmacao()).toBe('Passo marcado como feito.');
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('expõe o papel do usuário', async () => {
    expect(servico(false).ehAdmin()).toBe(false);
  });
});
