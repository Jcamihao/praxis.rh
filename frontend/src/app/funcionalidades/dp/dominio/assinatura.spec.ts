import { describe, expect, it } from 'vitest';
import {
  situacaoDoSelo,
  TEXTOS_MOTIVO_INVALIDA,
  type AssinaturaDto,
  type SituacaoAssinatura,
} from './assinatura';

const HASH = 'a'.repeat(64);
const OUTRO_HASH = 'b'.repeat(64);

function assinatura(extra: Partial<AssinaturaDto> = {}): AssinaturaDto {
  return {
    id: 's1',
    tipo: 'ASO',
    alvoId: 'aso1',
    hashConteudo: HASH,
    assinadoPorId: 'u1',
    assinadoPorNome: 'Ana',
    assinadoEm: '2026-12-01T10:00:00Z',
    valida: true,
    motivo: null,
    ...extra,
  };
}

function situacao(assinaturaAtual: AssinaturaDto | null): SituacaoAssinatura {
  return { hashAtual: HASH, assinatura: assinaturaAtual };
}

describe('situacaoDoSelo', () => {
  it('none sem assinatura', () => {
    expect(situacaoDoSelo(situacao(null))).toBe('none');
  });

  it('ok quando válida e o hash ainda bate', () => {
    expect(situacaoDoSelo(situacao(assinatura()))).toBe('ok');
  });

  it('alterado quando o conteúdo mudou depois de assinar', () => {
    const inválida = assinatura({ valida: false, motivo: 'CONTEUDO_ALTERADO' });
    expect(situacaoDoSelo(situacao(inválida))).toBe('alterado');
  });

  it('alterado quando válida mas o hash atual é outro', () => {
    const situacaoComOutroHash = {
      hashAtual: OUTRO_HASH,
      assinatura: assinatura(),
    };
    expect(situacaoDoSelo(situacaoComOutroHash)).toBe('alterado');
  });

  it('invalido quando o selo não confere', () => {
    const inválida = assinatura({ valida: false, motivo: 'SELO_INVALIDO' });
    expect(situacaoDoSelo(situacao(inválida))).toBe('invalido');
  });

  it('invalido quando não há motivo informado', () => {
    const inválida = assinatura({ valida: false, motivo: null });
    expect(situacaoDoSelo(situacao(inválida))).toBe('invalido');
  });

  it('corrigido vence qualquer assinatura para ASO corrigido', () => {
    expect(situacaoDoSelo(situacao(assinatura()), true)).toBe('corrigido');
    expect(situacaoDoSelo(situacao(null), true)).toBe('corrigido');
  });

  it('textos de motivo para o aviso rosa', () => {
    expect(TEXTOS_MOTIVO_INVALIDA.CONTEUDO_ALTERADO).toBe(
      'O conteúdo mudou depois da assinatura.',
    );
    expect(TEXTOS_MOTIVO_INVALIDA.SELO_INVALIDO).toBe(
      'Não foi possível conferir o selo desta assinatura.',
    );
  });
});
