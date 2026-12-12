import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { LimiteExcedidoException } from '../comum/limite-excedido';
import { ExportacaoFolhaService } from './exportacao-folha.service';

const ator = { escritorioId: 'esc-a', usuarioId: 'usr-a' };
const EMPRESA = '6f1c2a3e-8b4d-4c5e-9f00-112233445566';
const COMPETENCIA_ID = '7a2b3c4d-1111-4222-8333-444455556666';
const DADOS = { empresaClienteId: EMPRESA, competencia: '2026-03' };

type Ambiente = {
  empresa?: { id: string; nome: string; cnpj: string } | null;
  competencia?: { id: string; estado: string; fechadaEm: Date | null } | null;
  linhas?: unknown[];
  limiteRecusa?: boolean;
  auditoriaFalha?: boolean;
};

function montar(amb: Ambiente = {}) {
  const chamadas: string[] = [];
  const empresa =
    amb.empresa === undefined
      ? { id: EMPRESA, nome: 'Praxis Ltda', cnpj: '11222333000181' }
      : amb.empresa;
  const competencia =
    amb.competencia === undefined
      ? {
          id: COMPETENCIA_ID,
          estado: 'FECHADA',
          fechadaEm: new Date('2026-04-05T12:00:00Z'),
        }
      : amb.competencia;
  const tx = {
    empresaCliente: {
      findUnique: jest.fn(() => {
        chamadas.push('leu-empresa');
        return Promise.resolve(empresa);
      }),
    },
    competenciaFolha: {
      findFirst: jest.fn(() => {
        chamadas.push('leu-competencia');
        return Promise.resolve(competencia);
      }),
    },
    folhaLinha: {
      findMany: jest.fn(() => {
        chamadas.push('leu-linhas');
        return Promise.resolve(amb.linhas ?? []);
      }),
    },
  };
  const tenant = {
    run: jest.fn((_escritorioId: string, fn: (t: unknown) => unknown) => {
      chamadas.push('tx');
      return fn(tx);
    }),
  };
  const auditoria = {
    registrar: jest.fn(() => {
      chamadas.push('auditoria');
      if (amb.auditoriaFalha)
        return Promise.reject(new Error('falha de auditoria'));
      return Promise.resolve();
    }),
  };
  const limite = {
    contar: jest.fn(() => {
      chamadas.push('limite');
      if (amb.limiteRecusa) throw new LimiteExcedidoException(120);
    }),
  };
  const service = new ExportacaoFolhaService(
    tenant as never,
    auditoria,
    limite as never,
  );
  return { service, chamadas, tx, auditoria, limite, tenant };
}

describe('ExportacaoFolhaService.exportar', () => {
  it('competencia FECHADA: devolve json e csv como strings', async () => {
    const { service } = montar();
    const arquivos = await service.exportar(ator, DADOS);
    expect(typeof arquivos.json).toBe('string');
    expect(typeof arquivos.csv).toBe('string');
    expect(
      (JSON.parse(arquivos.json) as { competencia: string }).competencia,
    ).toBe('2026-03');
  });

  it('ordem: limite -> leitura -> auditoria -> resposta', async () => {
    const { service, chamadas } = montar();
    await service.exportar(ator, DADOS);
    expect(chamadas).toEqual([
      'limite',
      'tx',
      'leu-empresa',
      'leu-competencia',
      'leu-linhas',
      'auditoria',
    ]);
  });

  it('conta no recurso FOLHA do usuario, antes de qualquer leitura', async () => {
    const { service, limite } = montar();
    await service.exportar(ator, DADOS);
    expect(limite.contar).toHaveBeenCalledWith('usr-a', 'FOLHA');
  });

  it('limite estourado: 429 sem tocar no banco', async () => {
    const { service, tenant } = montar({ limiteRecusa: true });
    await expect(service.exportar(ator, DADOS)).rejects.toThrow(
      LimiteExcedidoException,
    );
    expect(tenant.run).not.toHaveBeenCalled();
  });

  it('empresa inexistente ou de outro escritorio: 404 e sem auditoria', async () => {
    const { service, auditoria } = montar({ empresa: null });
    await expect(service.exportar(ator, DADOS)).rejects.toThrow(
      new NotFoundException('empresa nao encontrada'),
    );
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('competencia inexistente para a empresa: 404', async () => {
    const { service } = montar({ competencia: null });
    await expect(service.exportar(ator, DADOS)).rejects.toThrow(
      new NotFoundException('competencia nao encontrada'),
    );
  });

  it.each(['ABERTA', 'CONSOLIDADA', 'CALCULADA'])(
    'competencia %s: 422 competencia nao fechada, sem leitura de linhas nem auditoria',
    async (estado) => {
      const { service, tx, auditoria } = montar({
        competencia: { id: COMPETENCIA_ID, estado, fechadaEm: null },
      });
      await expect(service.exportar(ator, DADOS)).rejects.toThrow(
        new UnprocessableEntityException('competencia nao fechada'),
      );
      expect(tx.folhaLinha.findMany).not.toHaveBeenCalled();
      expect(auditoria.registrar).not.toHaveBeenCalled();
    },
  );

  it('audita EXPOROU em CompetenciaFolha com o id da competencia, dentro da transacao', async () => {
    const { service, auditoria, chamadas } = montar();
    await service.exportar(ator, DADOS);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      ator,
      'EXPOROU',
      'CompetenciaFolha',
      COMPETENCIA_ID,
    );
    expect(chamadas.indexOf('tx')).toBeLessThan(chamadas.indexOf('auditoria'));
  });

  it('falha de auditoria: a rota falha e nada e devolvido (fail-closed)', async () => {
    const { service } = montar({ auditoriaFalha: true });
    await expect(service.exportar(ator, DADOS)).rejects.toThrow(
      'falha de auditoria',
    );
  });

  it('filtra a competencia e as linhas pelo escritorio do token', async () => {
    const { service, tx } = montar();
    await service.exportar(ator, DADOS);
    const [primeira] = tx.competenciaFolha.findFirst.mock.calls as unknown as [
      [{ where: Record<string, unknown> }],
    ];
    expect(primeira[0].where).toMatchObject({
      escritorioId: 'esc-a',
      empresaClienteId: EMPRESA,
      ano: 2026,
      mes: 3,
    });
    const [segunda] = tx.folhaLinha.findMany.mock.calls as unknown as [
      [{ where: Record<string, unknown> }],
    ];
    expect(segunda[0].where).toMatchObject({
      escritorioId: 'esc-a',
      competenciaId: COMPETENCIA_ID,
    });
  });
});
