import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { CriptografiaService } from '../../criptografia/criptografia.service';
import { MODULOS, type ModulosService } from '../../modulos/modulos.service';
import type { TenantPrismaService } from '../../prisma/tenant-prisma.service';
import type { LembretesService } from '../lembretes.service';
import { aadDaPendencia } from './campos';
import type {
  NovaPendencia,
  PendenciasRegraRepositorio,
} from './pendencias-regra.repositorio';
import {
  PendenciasRegraService,
  LIMITE_LISTA_PENDENCIAS,
} from './pendencias-regra.service';
import type {
  CandidatoPendencia,
  EstadoPendencia,
  FontePendencia,
  OrigemPendencia,
} from './tipos';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const ATOR = { escritorioId: ESC, usuarioId: USR, papel: 'ADMIN' as const };
const AGORA = new Date('2026-12-10T12:00:00Z');
const TX = { marca: 'tx' };

type Linha = {
  id: string;
  origem: OrigemPendencia;
  chave: string;
  empresaClienteId: string | null;
  pessoaId: string | null;
  vinculoId: string | null;
  titulo: string;
  venceEm: Date;
  estado: EstadoPendencia;
  lembreteId: string | null;
  decididoEm: Date | null;
  resolvidoEm: Date | null;
};

function linha(extra: Partial<Linha> = {}): Linha {
  return {
    id: randomUUID(),
    origem: 'DOCUMENTO_VENCENDO',
    chave: 'DOC:1:2027-01-15',
    empresaClienteId: 'e1',
    pessoaId: 'p1',
    vinculoId: 'v1',
    titulo: 'C:Documento RG de Ana vence em 15/01/2027',
    venceEm: new Date('2027-01-15T00:00:00Z'),
    estado: 'SUGERIDA',
    lembreteId: null,
    decididoEm: null,
    resolvidoEm: null,
    ...extra,
  };
}

function fonteFalsa(
  origem: OrigemPendencia,
  candidatos: CandidatoPendencia[],
  completa = true,
): FontePendencia {
  return {
    origem,
    modulo: 'PESSOAS',
    coletar: jest.fn().mockResolvedValue({ candidatos, completa }),
  };
}

type Repo = {
  existentesDaOrigem: jest.Mock;
  criarSugeridas: jest.Mock;
  resolver: jest.Mock;
  reabrir: jest.Mock;
  listar: jest.Mock;
  contar: jest.Mock;
  travar: jest.Mock;
  buscar: jest.Mock;
  aceitar: jest.Mock;
  dispensar: jest.Mock;
};

function montar(fontes: FontePendencia[], repoPadrao: Partial<Repo> = {}) {
  const repo: Repo = {
    existentesDaOrigem: jest.fn().mockResolvedValue([]),
    criarSugeridas: jest.fn().mockResolvedValue(undefined),
    resolver: jest.fn().mockResolvedValue(undefined),
    reabrir: jest.fn().mockResolvedValue(undefined),
    listar: jest.fn().mockResolvedValue([]),
    contar: jest.fn().mockResolvedValue(0),
    travar: jest.fn().mockResolvedValue(true),
    buscar: jest.fn().mockResolvedValue(null),
    aceitar: jest.fn().mockResolvedValue(1),
    dispensar: jest.fn().mockResolvedValue(1),
    ...repoPadrao,
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (tx: unknown) => unknown) => fn(TX)),
  };
  const lembretes = {
    criarEm: jest.fn().mockResolvedValue({
      id: 'L1',
      titulo: 'Documento RG de Ana vence em 15/01/2027',
      venceEm: '2027-01-15',
    }),
  };
  const auditoria = { registrar: jest.fn().mockResolvedValue(undefined) };
  const criptografia = {
    cifrar: jest.fn((_e: string, texto: string) => 'C:' + texto),
    decifrar: jest.fn((_e: string, valor: string) => valor.slice(2)),
  };
  const modulos = {
    liberadosAoUsuario: jest.fn().mockResolvedValue([...MODULOS]),
  };
  const service = new PendenciasRegraService(
    tenant as unknown as TenantPrismaService,
    repo as unknown as PendenciasRegraRepositorio,
    lembretes as unknown as LembretesService,
    auditoria,
    criptografia as unknown as CriptografiaService,
    modulos as unknown as ModulosService,
    fontes,
    () => AGORA,
  );
  return {
    service,
    repo,
    tenant,
    lembretes,
    auditoria,
    criptografia,
    modulos,
  };
}

const cand = (
  chave: string,
  titulo = 'Documento RG de Ana vence em 15/01/2027',
): CandidatoPendencia => ({
  chave,
  empresaClienteId: 'e1',
  pessoaId: 'p1',
  vinculoId: 'v1',
  titulo,
  venceEm: '2027-01-15',
});

describe('PendenciasRegraService.listar', () => {
  it('linha ilegivel nao derruba a lista: sai da lista, conta em ilegiveis e registra log sem dado pessoal', async () => {
    const boa = linha({
      id: 'b1',
      titulo: 'C:Documento RG de Ana vence em 15/01/2027',
    });
    const quebrada = linha({ id: 'q1', titulo: 'QUEBRADO' });
    const { service, repo, criptografia } = montar([], {
      listar: jest.fn().mockResolvedValue([quebrada, boa]),
      contar: jest.fn().mockResolvedValue(2),
    });
    criptografia.decifrar.mockImplementation((_e: string, valor: string) => {
      if (valor === 'QUEBRADO') throw new Error('auth tag invalida');
      return valor.slice(2);
    });
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    const r = await service.listar(ATOR, 'SUGERIDA');

    expect(r.itens.map((i) => i.id)).toEqual(['b1']);
    expect(r.ilegiveis).toBe(1);
    expect(r.total).toBe(2);
    expect(repo.listar).toHaveBeenCalledTimes(1);
    const mensagem = String(warn.mock.calls[0][0]);
    expect(JSON.parse(mensagem)).toEqual({
      evento: 'pendencia_ilegivel',
      origem: 'DOCUMENTO_VENCENDO',
      pendenciaId: 'q1',
    });
    expect(mensagem).not.toMatch(/Ana|RG|QUEBRADO/);
    warn.mockRestore();
  });

  it('chave de volta com RESOLVIDA: reabre pelo id, sem criar', async () => {
    const fonte = fonteFalsa('DOCUMENTO_VENCENDO', [cand('A')]);
    const { service, repo } = montar([fonte], {
      existentesDaOrigem: jest
        .fn()
        .mockResolvedValue([{ id: 'r1', chave: 'A', estado: 'RESOLVIDA' }]),
    });

    await service.listar(ATOR, 'SUGERIDA');

    expect(repo.reabrir).toHaveBeenCalledWith(TX, ESC, ['r1']);
    const [, linhas] = repo.criarSugeridas.mock.calls[0] as [
      unknown,
      unknown[],
    ];
    expect(linhas).toEqual([]);
  });

  it('consulta de existentes recebe so as chaves da coleta e a origem', async () => {
    const fonte = fonteFalsa('DOCUMENTO_VENCENDO', [cand('A'), cand('B')]);
    const { service, repo } = montar([fonte]);

    await service.listar(ATOR, 'SUGERIDA');

    expect(repo.existentesDaOrigem).toHaveBeenCalledWith(
      TX,
      ESC,
      'DOCUMENTO_VENCENDO',
      ['A', 'B'],
    );
  });

  it('sincroniza antes de ler a lista', async () => {
    const { service, repo } = montar([fonteFalsa('DOCUMENTO_VENCENDO', [])]);
    await service.listar(ATOR, 'SUGERIDA');
    const ordem = [repo.existentesDaOrigem, repo.listar].map(
      (m) => m.mock.invocationCallOrder[0],
    );
    expect(ordem[0]).toBeLessThan(ordem[1]);
  });

  it('cria as sugestoes novas com titulo cifrado, sem valor de campo alem do necessario', async () => {
    const { service, repo, criptografia } = montar([
      fonteFalsa('DOCUMENTO_VENCENDO', [cand('K-1')]),
    ]);
    await service.listar(ATOR, 'SUGERIDA');
    const [, linhas] = repo.criarSugeridas.mock.calls[0] as [
      unknown,
      NovaPendencia[],
    ];
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toEqual(
      expect.objectContaining({
        escritorioId: ESC,
        origem: 'DOCUMENTO_VENCENDO',
        chave: 'K-1',
        empresaClienteId: 'e1',
        pessoaId: 'p1',
        vinculoId: 'v1',
        titulo: 'C:Documento RG de Ana vence em 15/01/2027',
      }),
    );
    expect(linhas[0].venceEm).toEqual(new Date('2027-01-15T00:00:00Z'));
    expect(criptografia.cifrar).toHaveBeenCalledWith(
      ESC,
      'Documento RG de Ana vence em 15/01/2027',
      aadDaPendencia(linhas[0].id, ESC),
    );
  });

  it('titulo acima de 120 entra cortado antes de cifrar', async () => {
    const longo = 'X'.repeat(300);
    const { service, criptografia } = montar([
      fonteFalsa('DOCUMENTO_VENCENDO', [cand('K-1', longo)]),
    ]);
    await service.listar(ATOR, 'SUGERIDA');
    const [texto] = criptografia.cifrar.mock.calls[0].slice(1);
    expect(texto).toHaveLength(120);
  });

  it('coleta incompleta cria o que veio e nao resolve nada', async () => {
    const existente = linha({ id: 'antiga', chave: 'K-2' });
    const { service, repo } = montar(
      [fonteFalsa('DOCUMENTO_VENCENDO', [cand('K-1')], false)],
      {
        existentesDaOrigem: jest.fn().mockResolvedValue([existente]),
      },
    );
    await service.listar(ATOR, 'SUGERIDA');
    expect(repo.criarSugeridas).toHaveBeenCalled();
    expect(repo.resolver).not.toHaveBeenCalled();
  });

  it('modulo desligado (coleta vazia e completa) resolve as SUGERIDAS da origem', async () => {
    const existente = linha({ id: 'antiga', chave: 'K-2' });
    const { service, repo } = montar([fonteFalsa('DOCUMENTO_VENCENDO', [])], {
      existentesDaOrigem: jest
        .fn()
        .mockResolvedValue([
          { id: 'antiga', chave: existente.chave, estado: 'SUGERIDA' },
        ]),
    });
    await service.listar(ATOR, 'SUGERIDA');
    expect(repo.resolver).toHaveBeenCalledWith(TX, ESC, ['antiga'], AGORA);
  });

  it('o motor consulta so a origem de cada fonte', async () => {
    const outra = fonteFalsa('DOCUMENTO_VENCENDO', []);
    const { service, repo } = montar([outra]);
    await service.listar(ATOR, 'SUGERIDA');
    expect(repo.existentesDaOrigem).toHaveBeenCalledWith(
      TX,
      ESC,
      'DOCUMENTO_VENCENDO',
      [],
    );
  });

  it('so lista origens cujo modulo a restricao do usuario libera', async () => {
    const fontes = [
      fonteFalsa('DOCUMENTO_VENCENDO', []),
      { ...fonteFalsa('CAT_PRAZO', []), modulo: 'DP' as const },
      { ...fonteFalsa('FOLHA_TETO_HE', []), modulo: 'FOLHA' as const },
    ];
    const { service, repo, modulos } = montar(fontes);
    modulos.liberadosAoUsuario.mockResolvedValue(['FOLHA']);
    await service.listar(ATOR, 'SUGERIDA');
    const origensListadas = (repo.listar.mock.calls as unknown[][])[0][3];
    expect(origensListadas).toEqual(['FOLHA_TETO_HE']);
    expect((repo.contar.mock.calls as unknown[][])[0][3]).toEqual([
      'FOLHA_TETO_HE',
    ]);
  });

  it('nova origem entra so por fonte nova: o motor aceita qualquer FontePendencia', async () => {
    const fonteNova: FontePendencia = {
      origem: 'DOCUMENTO_VENCENDO',
      modulo: 'PESSOAS',
      coletar: () =>
        Promise.resolve({ candidatos: [cand('FALSA-1')], completa: true }),
    };
    const { service, repo } = montar([fonteNova]);
    await service.listar(ATOR, 'SUGERIDA');
    const [, linhas] = repo.criarSugeridas.mock.calls[0] as [
      unknown,
      NovaPendencia[],
    ];
    expect(linhas.map((l) => l.chave)).toEqual(['FALSA-1']);
  });

  it('devolve total e itens decifrados, sem campos de contato', async () => {
    const { service } = montar([fonteFalsa('DOCUMENTO_VENCENDO', [])], {
      listar: jest.fn().mockResolvedValue([linha({ id: 'a' })]),
      contar: jest.fn().mockResolvedValue(3),
    });
    const r = await service.listar(ATOR, 'SUGERIDA');
    expect(r.total).toBe(3);
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0].titulo).toBe('Documento RG de Ana vence em 15/01/2027');
    expect(Object.keys(r.itens[0]).sort()).toEqual([
      'decididoEm',
      'empresaClienteId',
      'estado',
      'id',
      'lembreteId',
      'origem',
      'pessoaId',
      'resolvidoEm',
      'titulo',
      'venceEm',
      'vinculoId',
    ]);
  });

  it('limite da lista e 100', () => {
    expect(LIMITE_LISTA_PENDENCIAS).toBe(100);
  });
});

describe('PendenciasRegraService.aceitar', () => {
  it('pendencia que nao existe no escritorio = 404', async () => {
    const { service } = montar([], {
      travar: jest.fn().mockResolvedValue(false),
    });
    await expect(service.aceitar(ATOR, 'x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('UPDATE que nao atinge exatamente uma linha = 409 e nao cria pendencia decidida', async () => {
    const { service, repo } = montar([], {
      travar: jest.fn().mockResolvedValue(true),
      buscar: jest.fn().mockResolvedValue(linha({ id: 'p1' })),
      aceitar: jest.fn().mockResolvedValue(0),
    });

    await expect(service.aceitar(ATOR, 'p1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repo.aceitar).toHaveBeenCalledTimes(1);
  });

  it('pendencia ja decidida = 409', async () => {
    const { service } = montar([], {
      travar: jest.fn().mockResolvedValue(true),
      buscar: jest
        .fn()
        .mockResolvedValue(
          linha({ estado: 'ACEITA', lembreteId: 'L9', decididoEm: AGORA }),
        ),
    });
    await expect(service.aceitar(ATOR, 'p')).rejects.toThrow(
      new ConflictException('pendencia ja decidida'),
    );
  });

  it('cria o lembrete dentro da mesma transacao e marca ACEITA com o recibo', async () => {
    const pid = randomUUID();
    const { service, repo, lembretes, tenant, auditoria } = montar([], {
      travar: jest.fn().mockResolvedValue(true),
      buscar: jest.fn().mockResolvedValue(linha({ id: pid })),
    });
    const recibo = await service.aceitar(ATOR, pid);
    expect(tenant.run).toHaveBeenCalledTimes(1);
    expect(lembretes.criarEm).toHaveBeenCalledWith(TX, ESC, USR, {
      titulo: 'Documento RG de Ana vence em 15/01/2027',
      venceEm: '2027-01-15',
    });
    expect(repo.aceitar).toHaveBeenCalledWith(TX, ESC, pid, 'L1', USR, AGORA);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      TX,
      ATOR,
      'ALTEROU',
      'PendenciaRegra',
      pid,
    );
    expect(recibo).toEqual({
      pendenciaId: pid,
      estado: 'ACEITA',
      lembrete: {
        id: 'L1',
        titulo: 'Documento RG de Ana vence em 15/01/2027',
        venceEm: '2027-01-15',
      },
    });
  });

  it('trava a linha antes de checar o estado', async () => {
    const pid = randomUUID();
    const { service, repo } = montar([], {
      travar: jest.fn().mockResolvedValue(true),
      buscar: jest.fn().mockResolvedValue(linha({ id: pid })),
    });
    await service.aceitar(ATOR, pid);
    expect(repo.travar.mock.invocationCallOrder[0]).toBeLessThan(
      repo.buscar.mock.invocationCallOrder[0],
    );
  });

  it('falha ao gravar a marcacao propaga: o lembrete criado antes e desfeito pela transacao', async () => {
    const pid = randomUUID();
    const { service } = montar([], {
      travar: jest.fn().mockResolvedValue(true),
      buscar: jest.fn().mockResolvedValue(linha({ id: pid })),
      aceitar: jest.fn().mockRejectedValue(new Error('falha de banco')),
    });
    await expect(service.aceitar(ATOR, pid)).rejects.toThrow('falha de banco');
  });
});

describe('PendenciasRegraService.dispensar', () => {
  it('pendencia que nao existe = 404', async () => {
    const { service } = montar([], {
      travar: jest.fn().mockResolvedValue(false),
    });
    await expect(service.dispensar(ATOR, 'x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('ja decidida = 409 e nao grava', async () => {
    const { service, repo } = montar([], {
      travar: jest.fn().mockResolvedValue(true),
      buscar: jest.fn().mockResolvedValue(linha({ estado: 'DISPENSADA' })),
    });
    await expect(service.dispensar(ATOR, 'p')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repo.dispensar).not.toHaveBeenCalled();
  });

  it('SUGERIDA vira DISPENSADA com recibo e auditoria', async () => {
    const pid = randomUUID();
    const { service, repo, auditoria } = montar([], {
      travar: jest.fn().mockResolvedValue(true),
      buscar: jest.fn().mockResolvedValue(linha({ id: pid })),
    });
    const recibo = await service.dispensar(ATOR, pid);
    expect(repo.dispensar).toHaveBeenCalledWith(TX, ESC, pid, USR, AGORA);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      TX,
      ATOR,
      'ALTEROU',
      'PendenciaRegra',
      pid,
    );
    expect(recibo).toEqual({
      pendenciaId: pid,
      estado: 'DISPENSADA',
      decididoEm: AGORA.toISOString(),
    });
  });
});
