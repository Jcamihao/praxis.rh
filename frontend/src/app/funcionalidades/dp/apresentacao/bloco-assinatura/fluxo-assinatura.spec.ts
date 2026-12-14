/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssinaturaDto } from '../../dominio/assinatura';
import { FluxoAssinatura } from './fluxo-assinatura';

const HASH = 'a'.repeat(64);
const recibo = { id: 'as1', valida: true } as AssinaturaDto;

describe('FluxoAssinatura', () => {
  let assinar: ReturnType<typeof vi.fn>;
  let aplicarRecibo: ReturnType<typeof vi.fn>;
  let recarregar: ReturnType<typeof vi.fn>;
  let hash: string | null;
  let fluxo: FluxoAssinatura;

  beforeEach(() => {
    hash = HASH;
    assinar = vi.fn(async () => recibo);
    aplicarRecibo = vi.fn();
    recarregar = vi.fn(async () => true);
    fluxo = new FluxoAssinatura(
      { hashVisto: () => hash, assinar, aplicarRecibo, recarregar },
      { sucesso: 'ASO assinado.', falha: 'Não deu para assinar.' },
    );
    fluxo.abrir();
  });

  it('envia o hash que a pessoa viu, aplica o recibo e fecha', async () => {
    await fluxo.confirmar();
    expect(assinar).toHaveBeenCalledWith(HASH);
    expect(aplicarRecibo).toHaveBeenCalledWith(HASH, recibo);
    expect(fluxo.modalAberto()).toBe(false);
    expect(fluxo.mensagem()).toBe('ASO assinado.');
    expect(recarregar).not.toHaveBeenCalled();
  });

  it('fechar durante a assinatura não fecha o modal', async () => {
    let liberar: () => void = () => undefined;
    assinar.mockImplementation(
      () =>
        new Promise<AssinaturaDto>((resolver) => {
          liberar = () => resolver(recibo);
        }),
    );
    const envio = fluxo.confirmar();
    await fluxo.fechar();
    expect(fluxo.modalAberto()).toBe(true);
    expect(recarregar).not.toHaveBeenCalled();
    liberar();
    await envio;
  });

  it('sem hash lido não assina', async () => {
    hash = null;
    await fluxo.confirmar();
    expect(assinar).not.toHaveBeenCalled();
  });

  it('conteúdo mudou: recarrega, avisa e passa a assinar a versão atual', async () => {
    assinar.mockRejectedValue({
      status: 409,
      mensagem: 'conteudo mudou desde a leitura',
    });
    await fluxo.confirmar();
    expect(recarregar).toHaveBeenCalledTimes(1);
    expect(fluxo.modalAberto()).toBe(true);
    expect(fluxo.versaoAtualizada()).toBe(true);
    expect(fluxo.aviso()).toEqual({
      titulo: 'Conteúdo mudou desde a leitura.',
      detalhe: 'O resumo acima foi atualizado. Confira antes de assinar.',
      desconhecido: false,
    });
    expect(aplicarRecibo).not.toHaveBeenCalled();
  });

  it('conteúdo mudou e a releitura falhou: diz que o resumo não atualizou', async () => {
    assinar.mockRejectedValue({
      status: 409,
      mensagem: 'conteudo mudou desde a leitura',
    });
    recarregar.mockResolvedValue(false);
    await fluxo.confirmar();
    expect(fluxo.versaoAtualizada()).toBe(false);
    expect(fluxo.aviso()?.detalhe).toContain('Não deu para atualizar');
  });

  it('já assinado: recarrega, fecha e informa', async () => {
    assinar.mockRejectedValue({
      status: 409,
      mensagem: 'conteudo ja assinado',
    });
    await fluxo.confirmar();
    expect(recarregar).toHaveBeenCalledTimes(1);
    expect(fluxo.modalAberto()).toBe(false);
    expect(fluxo.mensagem()).toBe('Conteúdo já assinado.');
  });

  it('ASO corrigido: recarrega, fecha e informa o motivo', async () => {
    assinar.mockRejectedValue({
      status: 409,
      mensagem: 'aso corrigido nao pode ser assinado',
    });
    await fluxo.confirmar();
    expect(fluxo.modalAberto()).toBe(false);
    expect(fluxo.mensagem()).toBe('ASO corrigido não pode ser assinado.');
  });

  it('rede ou 5xx: resultado desconhecido, sem reenvio; fechar relê o estado', async () => {
    for (const status of [0, 500]) {
      assinar.mockClear();
      recarregar.mockClear();
      assinar.mockRejectedValue({ status, mensagem: 'x' });
      fluxo.abrir();
      await fluxo.confirmar();
      expect(assinar).toHaveBeenCalledTimes(1);
      expect(fluxo.aviso()?.desconhecido).toBe(true);
      expect(fluxo.modalAberto()).toBe(true);
      expect(recarregar).not.toHaveBeenCalled();
      await fluxo.fechar();
      expect(fluxo.modalAberto()).toBe(false);
      expect(recarregar).toHaveBeenCalledTimes(1);
    }
  });

  it('outro erro de regra fica no modal com o texto do padrão', async () => {
    assinar.mockRejectedValue({ status: 403, mensagem: 'x' });
    await fluxo.confirmar();
    expect(fluxo.aviso()?.desconhecido).toBe(false);
    expect(fluxo.modalAberto()).toBe(true);
  });

  it('não envia duas vezes enquanto assina', async () => {
    let liberar: (v: AssinaturaDto) => void = () => undefined;
    assinar.mockReturnValue(new Promise((r) => (liberar = r)));
    const primeira = fluxo.confirmar();
    await fluxo.confirmar();
    expect(assinar).toHaveBeenCalledTimes(1);
    liberar(recibo);
    await primeira;
  });
});
