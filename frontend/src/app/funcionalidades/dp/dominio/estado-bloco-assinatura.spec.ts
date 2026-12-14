import { describe, expect, it } from 'vitest';
import type { AssinaturaDto, SituacaoAssinatura } from './assinatura';
import {
  dataHoraDaAssinatura,
  estadoDoBlocoAssinatura,
  type TipoAssinado,
} from './estado-bloco-assinatura';

const HASH = 'a'.repeat(64);
const ASSINADO_EM = '2026-12-10T13:42:00.000Z';

function assinatura(extra: Partial<AssinaturaDto> = {}): AssinaturaDto {
  return {
    id: 'as1',
    tipo: 'ASO',
    alvoId: 'a1',
    hashConteudo: HASH,
    assinadoPorId: 'u1',
    assinadoPorNome: 'Marina Alves',
    assinadoEm: ASSINADO_EM,
    valida: true,
    motivo: null,
    ...extra,
  };
}

function estado(
  situacao: SituacaoAssinatura,
  opcoes: { tipo?: TipoAssinado; corrigido?: boolean; ehAdmin?: boolean } = {},
) {
  return estadoDoBlocoAssinatura({
    tipo: opcoes.tipo ?? 'ASO',
    situacao,
    corrigido: opcoes.corrigido ?? false,
    ehAdmin: opcoes.ehAdmin ?? true,
  });
}

describe('dataHoraDaAssinatura', () => {
  it('formata dd/mm/aaaa hh:mm no relógio local', () => {
    const data = new Date(ASSINADO_EM);
    const esperado = `${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')}/${data.getFullYear()} ${String(data.getHours()).padStart(2, '0')}:${String(data.getMinutes()).padStart(2, '0')}`;
    expect(dataHoraDaAssinatura(ASSINADO_EM)).toBe(esperado);
    expect(dataHoraDaAssinatura(ASSINADO_EM)).toMatch(
      /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/,
    );
  });

  it('data inválida vira vazio', () => {
    expect(dataHoraDaAssinatura('x')).toBe('');
  });
});

describe('estadoDoBlocoAssinatura', () => {
  it('sem assinatura: ADMIN vê o botão Assinar', () => {
    const e = estado({ hashAtual: HASH, assinatura: null });
    expect(e).toMatchObject({
      selo: 'none',
      linha: 'Ainda sem assinatura.',
      rotuloAcao: 'Assinar',
      motivo: null,
      aviso: null,
    });
  });

  it('sem assinatura: ANALISTA vê o motivo, sem botão', () => {
    const e = estado({ hashAtual: HASH, assinatura: null }, { ehAdmin: false });
    expect(e.rotuloAcao).toBeNull();
    expect(e.motivo).toBe('Só administradores assinam.');
  });

  it('assinado e íntegro: quem, quando e Conteúdo íntegro, sem ação', () => {
    const e = estado({ hashAtual: HASH, assinatura: assinatura() });
    expect(e.selo).toBe('ok');
    expect(e.rotuloSelo).toBe('Conteúdo íntegro');
    expect(e.linha).toBe(
      `Assinado por Marina Alves em ${dataHoraDaAssinatura(ASSINADO_EM)}`,
    );
    expect(e.rotuloAcao).toBeNull();
    expect(e.motivo).toBeNull();
  });

  it('conteúdo alterado: aviso rosa e Assinar de novo só para ADMIN', () => {
    const situacao = {
      hashAtual: 'b'.repeat(64),
      assinatura: assinatura({ valida: false, motivo: 'CONTEUDO_ALTERADO' }),
    } as const;
    const admin = estado(situacao);
    expect(admin.selo).toBe('alterado');
    expect(admin.aviso).toBe('O conteúdo mudou depois da assinatura.');
    expect(admin.detalheAviso).toBe('A assinatura deixou de valer.');
    expect(admin.rotuloAcao).toBe('Assinar de novo');
    const analista = estado(situacao, { ehAdmin: false });
    expect(analista.rotuloAcao).toBeNull();
    expect(analista.motivo).toBe('Só administradores assinam.');
  });

  it('selo inválido: aviso próprio e nenhuma ação', () => {
    const e = estado({
      hashAtual: HASH,
      assinatura: assinatura({ valida: false, motivo: 'SELO_INVALIDO' }),
    });
    expect(e.selo).toBe('invalido');
    expect(e.aviso).toBe('Não foi possível conferir o selo desta assinatura.');
    expect(e.rotuloAcao).toBeNull();
    expect(e.motivo).toBeNull();
  });

  it('ASO corrigido nunca assina, mesmo para ADMIN', () => {
    const e = estado(
      { hashAtual: HASH, assinatura: assinatura() },
      { corrigido: true },
    );
    expect(e.selo).toBe('corrigido');
    expect(e.linha).toBe('Este registro foi corrigido e ficou guardado.');
    expect(e.rotuloAcao).toBeNull();
    expect(e.motivo).toBe('ASO corrigido não pode ser assinado.');
  });

  it('PGR ignora a marca de corrigido', () => {
    const e = estado(
      { hashAtual: HASH, assinatura: null },
      { tipo: 'PGR', corrigido: true },
    );
    expect(e.selo).toBe('none');
    expect(e.rotuloAcao).toBe('Assinar');
  });
});
