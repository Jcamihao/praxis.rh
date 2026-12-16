import {
  feriasDoVinculo,
  origensDaVerba,
  LIMITE_ORIGENS_POR_VERBA,
} from './origens-verba';
import { snapshotZerado } from './entrada';

const VINCULO = 'v1';
const comHe = (...dias: string[]) => ({
  ...snapshotZerado(VINCULO),
  diasComHe: dias,
});
const FERIAS_ABRIL = { id: 'a1', inicio: '2026-04-10', fim: '2026-04-20' };

describe('origensDaVerba', () => {
  it('HE50 devolve uma origem PONTO_DIA por dia com hora extra, com o vinculo da linha', () => {
    expect(
      origensDaVerba('HE50', comHe('2026-11-03', '2026-11-04'), [], VINCULO),
    ).toEqual([
      { tipo: 'PONTO_DIA', vinculoId: VINCULO, dia: '2026-11-03' },
      { tipo: 'PONTO_DIA', vinculoId: VINCULO, dia: '2026-11-04' },
    ]);
  });

  it('HE100 e DSR_HE usam os mesmos dias com hora extra', () => {
    const snapshot = comHe('2026-11-03');
    expect(origensDaVerba('HE100', snapshot, [], VINCULO)).toHaveLength(1);
    expect(origensDaVerba('DSR_HE', snapshot, [], VINCULO)).toHaveLength(1);
  });

  it('FERIAS devolve AUSENCIA com o id da ausencia recebida', () => {
    expect(
      origensDaVerba(
        'FERIAS',
        snapshotZerado(VINCULO),
        [FERIAS_ABRIL],
        VINCULO,
      ),
    ).toEqual([{ tipo: 'AUSENCIA', vinculoId: VINCULO, id: 'a1' }]);
  });

  it('TERCO_FERIAS e ABONO_FERIAS tambem apontam para as ferias', () => {
    expect(
      origensDaVerba(
        'TERCO_FERIAS',
        snapshotZerado(VINCULO),
        [FERIAS_ABRIL],
        VINCULO,
      ),
    ).toHaveLength(1);
    expect(
      origensDaVerba(
        'ABONO_FERIAS',
        snapshotZerado(VINCULO),
        [FERIAS_ABRIL],
        VINCULO,
      ),
    ).toHaveLength(1);
  });

  it('SALARIO_BASE e verba sem regra devolvem lista vazia', () => {
    const snapshot = comHe('2026-11-03');
    expect(
      origensDaVerba('SALARIO_BASE', snapshot, [FERIAS_ABRIL], VINCULO),
    ).toEqual([]);
    expect(origensDaVerba('INSS', snapshot, [FERIAS_ABRIL], VINCULO)).toEqual(
      [],
    );
  });

  it('AFASTAMENTO_EMPRESA nao tem origem nesta versao (snapshot de afastamento nao traz id)', () => {
    expect(
      origensDaVerba(
        'AFASTAMENTO_EMPRESA',
        comHe('2026-11-03'),
        [FERIAS_ABRIL],
        VINCULO,
      ),
    ).toEqual([]);
  });

  it('limita a LIMITE_ORIGENS_POR_VERBA origens por verba', () => {
    const dias = Array.from(
      { length: 31 },
      (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`,
    );
    const ausencias = Array.from({ length: 150 }, (_, i) => ({
      id: `a${String(i).padStart(3, '0')}`,
      inicio: '2026-04-01',
      fim: '2026-04-02',
    }));
    expect(origensDaVerba('HE50', comHe(...dias), [], VINCULO)).toHaveLength(
      31,
    );
    expect(
      origensDaVerba('FERIAS', snapshotZerado(VINCULO), ausencias, VINCULO),
    ).toHaveLength(LIMITE_ORIGENS_POR_VERBA);
  });

  it('ordem estavel: dias ordenados e ausencias por inicio e id', () => {
    const ausencias = [
      { id: 'b', inicio: '2026-05-01', fim: '2026-05-02' },
      { id: 'a', inicio: '2026-05-01', fim: '2026-05-03' },
      { id: 'c', inicio: '2026-04-01', fim: '2026-04-02' },
    ];
    expect(
      origensDaVerba('FERIAS', snapshotZerado(VINCULO), ausencias, VINCULO).map(
        (o) => o.id,
      ),
    ).toEqual(['c', 'a', 'b']);
    expect(
      origensDaVerba(
        'HE50',
        comHe('2026-11-04', '2026-11-03'),
        [],
        VINCULO,
      ).map((o) => o.dia),
    ).toEqual(['2026-11-03', '2026-11-04']);
  });
});

describe('feriasDoVinculo', () => {
  const mapa = new Map([
    [
      VINCULO,
      [
        { id: 'f1', tipo: 'FERIAS', inicio: '2026-03-10', fim: '2026-03-14' },
        { id: 'l1', tipo: 'LICENCA', inicio: '2026-03-01', fim: '2026-03-02' },
      ],
    ],
    [
      'outro',
      [{ id: 'f2', tipo: 'FERIAS', inicio: '2026-03-20', fim: '2026-03-25' }],
    ],
  ]);

  it('devolve so as ferias do proprio vinculo, sem campos extras', () => {
    expect(feriasDoVinculo(mapa, VINCULO)).toEqual([
      { id: 'f1', inicio: '2026-03-10', fim: '2026-03-14' },
    ]);
  });

  it('licenca nao vira origem de ferias', () => {
    expect(
      feriasDoVinculo(
        new Map([
          [
            VINCULO,
            [
              {
                id: 'l1',
                tipo: 'LICENCA',
                inicio: '2026-03-01',
                fim: '2026-03-02',
              },
            ],
          ],
        ]),
        VINCULO,
      ),
    ).toEqual([]);
  });

  it('vinculo sem ausencia devolve lista vazia', () => {
    expect(feriasDoVinculo(mapa, 'sem-ausencia')).toEqual([]);
  });
});
