import { FonteAfastamentoPrazo } from './fonte-afastamento-prazo';

// A fonte e cola prisma-motor: o calculo mora no service (candidatosPrazo) e na regra pura.
// Aqui so prova o contrato da fonte: gate do modulo, mapeamento em candidato do motor 18 e
// o teto de listagem virando coleta incompleta.

type Tx = { marca?: string };

function fonteCom(opcoes: {
  dpAtivo: boolean;
  coleta?: {
    candidatos: {
      afastamentoId: string;
      empresaClienteId: string;
      vinculoId: string;
      prazo: {
        codigo: 'CONCESSAO_MAIOR_15';
        descricao: string;
        venceEm: string;
      };
    }[];
    truncado: boolean;
  } | null;
}) {
  const chamadas: string[] = [];
  const tenant = {
    run: async (_id: string, fn: (tx: Tx) => Promise<unknown>) => {
      chamadas.push('run');
      return fn({});
    },
  };
  const modulos = {
    estaAtivo: () => Promise.resolve(opcoes.dpAtivo),
  };
  const afastamentos = {
    candidatosPrazo: () => {
      chamadas.push('candidatosPrazo');
      if (opcoes.coleta === null || opcoes.coleta === undefined) {
        return Promise.reject(new Error('candidatosPrazo nao deveria rodar'));
      }
      return Promise.resolve(opcoes.coleta);
    },
  };
  return {
    fonte: new FonteAfastamentoPrazo(
      tenant as never,
      modulos as never,
      afastamentos as never,
    ),
    chamadas,
  };
}

describe('FonteAfastamentoPrazo', () => {
  it('sem o modulo DP ligado: coleta vazia e completa, sem consultar afastamentos', async () => {
    const { fonte, chamadas } = fonteCom({ dpAtivo: false });
    await expect(fonte.coletar('esc-1')).resolves.toEqual({
      candidatos: [],
      completa: true,
    });
    expect(chamadas).toEqual(['run']);
  });

  it('mapeia candidato com chave por afastamento e codigo de prazo, titulo legivel e no-store de data', async () => {
    const { fonte } = fonteCom({
      dpAtivo: true,
      coleta: {
        truncado: false,
        candidatos: [
          {
            afastamentoId: 'af-1',
            empresaClienteId: 'emp-1',
            vinculoId: 'vin-1',
            prazo: {
              codigo: 'CONCESSAO_MAIOR_15',
              descricao: 'Auxilio-doenca: requisicao ate o 16o dia',
              venceEm: '2026-12-18',
            },
          },
        ],
      },
    });
    const coleta = await fonte.coletar('esc-1');
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toEqual([
      {
        chave: 'AFPR:af-1:CONCESSAO_MAIOR_15',
        empresaClienteId: 'emp-1',
        vinculoId: 'vin-1',
        titulo:
          'Prazo do afastamento (Auxilio-doenca: requisicao ate o 16o dia) vence em 18/12/2026',
        venceEm: '2026-12-18',
      },
    ]);
  });

  it('teto de listagem atingido: coleta marcada incompleta (motor nao pode resolver cegamente)', async () => {
    const { fonte } = fonteCom({
      dpAtivo: true,
      coleta: { truncado: true, candidatos: [] },
    });
    await expect(fonte.coletar('esc-1')).resolves.toEqual({
      candidatos: [],
      completa: false,
    });
  });
});
