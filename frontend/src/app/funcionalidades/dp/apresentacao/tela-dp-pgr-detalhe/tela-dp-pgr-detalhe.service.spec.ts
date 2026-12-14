/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  AssinarPgrUseCase,
  AtualizarPgrUseCase,
  ObterPgrUseCase,
  ObterSituacaoAssinaturaPgrUseCase,
} from '../../aplicacao/pgr.use-cases';
import type { AssinaturaDto } from '../../dominio/assinatura';
import type { FormularioPgr } from '../../dominio/formularios/formulario-pgr';
import type { PgrDto } from '../../dominio/pgr';
import { TelaDpPgrDetalheService } from './tela-dp-pgr-detalhe.service';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

const dto = (extra: Partial<PgrDto> = {}): PgrDto => ({
  id: 'p1',
  empresaClienteId: 'e1',
  cargo: 'Auxiliar de padeiro',
  risco: 'GRAU_3',
  agentes: 'Calor do forno.',
  atualizadoEm: '2026-10-20T12:00:00.000Z',
  ...extra,
});

const recibo = {
  id: 's1',
  valida: true,
  assinadoPorNome: 'Marina',
} as AssinaturaDto;

const formulario: FormularioPgr = {
  empresaClienteId: 'e1',
  cargo: 'Auxiliar de padeiro',
  risco: 'GRAU_4',
  agentes: '  Calor e ruído.  ',
};

describe('TelaDpPgrDetalheService', () => {
  let obter: ReturnType<typeof vi.fn>;
  let situacao: ReturnType<typeof vi.fn>;
  let atualizar: ReturnType<typeof vi.fn>;
  let assinar: ReturnType<typeof vi.fn>;

  function servico(admin = true): TelaDpPgrDetalheService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpPgrDetalheService,
        { provide: SessaoStore, useValue: { ehAdmin: signal(admin) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'p1' }),
              queryParamMap: convertToParamMap({ empresa: 'e1' }),
            },
          },
        },
        { provide: ObterPgrUseCase, useValue: { executar: obter } },
        { provide: AtualizarPgrUseCase, useValue: { executar: atualizar } },
        {
          provide: ObterSituacaoAssinaturaPgrUseCase,
          useValue: { executar: situacao },
        },
        { provide: AssinarPgrUseCase, useValue: { executar: assinar } },
      ],
    });
    return TestBed.inject(TelaDpPgrDetalheService);
  }

  beforeEach(() => {
    obter = vi.fn(async () => ({ pgr: dto(), empresa: 'Padaria' }));
    situacao = vi.fn(async () => ({ hashAtual: HASH_A, assinatura: null }));
    atualizar = vi.fn(async () => dto({ risco: 'GRAU_4' }));
    assinar = vi.fn(async () => recibo);
  });

  it('analista: não chama a API de PGR', async () => {
    const s = servico(false);
    await s.iniciar();
    expect(s.negado()).toBe(true);
    expect(s.carregando()).toBe(false);
    expect(obter).not.toHaveBeenCalled();
    expect(situacao).not.toHaveBeenCalled();
  });

  it('admin: carrega o PGR indicando a empresa do link, mais a situação da assinatura', async () => {
    const s = servico();
    await s.iniciar();
    expect(obter).toHaveBeenCalledWith('p1', 'e1');
    expect(s.subtitulo()).toBe('Padaria · Auxiliar de padeiro');
    expect(s.rotuloGrau()).toBe('Grau 3');
    expect(s.atualizadoEm()).toBe('20/10/2026');
    expect(s.situacao()?.hashAtual).toBe(HASH_A);
    expect(s.erroAssinatura()).toBe(false);
  });

  it('PGR que não existe vira "PGR não encontrado."', async () => {
    obter.mockResolvedValue(null);
    const s = servico();
    await s.iniciar();
    expect(s.erro()).toBe('PGR não encontrado.');
    expect(s.pgr()).toBeNull();
  });

  it('falha ao ler a assinatura não derruba o PGR; dá para tentar de novo', async () => {
    situacao.mockRejectedValueOnce({ status: 500 });
    const s = servico();
    await s.iniciar();
    expect(s.pgr()).not.toBeNull();
    expect(s.erroAssinatura()).toBe(true);
    await s.recarregarAssinatura();
    expect(s.erroAssinatura()).toBe(false);
    expect(s.situacao()?.hashAtual).toBe(HASH_A);
  });

  it('o resumo para assinar traz empresa, cargo, grau e agentes', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.resumoParaAssinar()).toEqual([
      { rotulo: 'Empresa', valor: 'Padaria' },
      { rotulo: 'Cargo', valor: 'Auxiliar de padeiro' },
      { rotulo: 'Grau de risco', valor: 'Grau 3' },
      { rotulo: 'Agentes', valor: 'Calor do forno.' },
    ]);
  });

  it('edita só grau e agentes (aparados); o recibo troca o PGR e a assinatura é relida', async () => {
    const s = servico();
    await s.iniciar();
    situacao.mockResolvedValue({ hashAtual: HASH_B, assinatura: null });
    s.abrirEdicao();
    await s.salvarEdicao(formulario);
    expect(atualizar).toHaveBeenCalledWith('p1', {
      risco: 'GRAU_4',
      agentes: 'Calor e ruído.',
    });
    expect(s.modalEdicao()).toBe(false);
    expect(s.aviso()).toBe('PGR salvo.');
    expect(s.rotuloGrau()).toBe('Grau 4');
    expect(s.situacao()?.hashAtual).toBe(HASH_B);
    expect(obter).toHaveBeenCalledTimes(1);
  });

  it('falha ao rereler a assinatura depois de salvar não desfaz o salvamento', async () => {
    const s = servico();
    await s.iniciar();
    situacao.mockRejectedValue({ status: 500 });
    await s.salvarEdicao(formulario);
    expect(s.aviso()).toBe('PGR salvo.');
    expect(s.rotuloGrau()).toBe('Grau 4');
    expect(s.situacao()).toBeNull();
    expect(s.erroAssinatura()).toBe(true);
    expect(atualizar).toHaveBeenCalledTimes(1);
  });

  it('erro do servidor ao salvar fica no modal, traduzido', async () => {
    atualizar.mockRejectedValue({
      status: 400,
      mensagem: 'agentes com conteudo clinico',
    });
    const s = servico();
    await s.iniciar();
    s.abrirEdicao();
    await s.salvarEdicao(formulario);
    expect(s.modalEdicao()).toBe(true);
    expect(s.avisoModal()?.titulo).toBe('Agentes com conteúdo clínico.');
    expect(s.rotuloGrau()).toBe('Grau 3');
  });

  it('resultado desconhecido ao salvar não fecha nem repete', async () => {
    atualizar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    s.abrirEdicao();
    await s.salvarEdicao(formulario);
    expect(s.avisoModal()?.desconhecido).toBe(true);
    expect(s.modalEdicao()).toBe(true);
    expect(atualizar).toHaveBeenCalledTimes(1);
  });

  it('assina enviando o hash que a pessoa viu; o recibo vira a situação, sem reler', async () => {
    const s = servico();
    await s.iniciar();
    s.fluxoAssinatura.abrir();
    await s.fluxoAssinatura.confirmar();
    expect(assinar).toHaveBeenCalledWith('p1', HASH_A);
    expect(s.situacao()).toEqual({ hashAtual: HASH_A, assinatura: recibo });
    expect(s.fluxoAssinatura.mensagem()).toBe('PGR assinado.');
    expect(s.fluxoAssinatura.modalAberto()).toBe(false);
    expect(situacao).toHaveBeenCalledTimes(1);
  });

  it('conteúdo mudou (409): recarrega PGR e hash, volta ao resumo novo, sem reenviar sozinho', async () => {
    assinar.mockRejectedValueOnce({
      status: 409,
      mensagem: 'conteudo mudou desde a leitura',
    });
    const s = servico();
    await s.iniciar();
    obter.mockResolvedValue({
      pgr: dto({ agentes: 'Calor e ruído.' }),
      empresa: 'Padaria',
    });
    situacao.mockResolvedValue({ hashAtual: HASH_B, assinatura: null });
    s.fluxoAssinatura.abrir();
    await s.fluxoAssinatura.confirmar();
    expect(assinar).toHaveBeenCalledTimes(1);
    expect(s.fluxoAssinatura.versaoAtualizada()).toBe(true);
    expect(s.fluxoAssinatura.modalAberto()).toBe(true);
    expect(s.resumoParaAssinar().at(-1)?.valor).toBe('Calor e ruído.');
    await s.fluxoAssinatura.confirmar();
    expect(assinar).toHaveBeenLastCalledWith('p1', HASH_B);
  });

  it('rede ou 5xx ao assinar: resultado desconhecido, não repete', async () => {
    assinar.mockRejectedValue({ status: 503, mensagem: 'x' });
    const s = servico();
    await s.iniciar();
    s.fluxoAssinatura.abrir();
    await s.fluxoAssinatura.confirmar();
    expect(s.fluxoAssinatura.aviso()?.desconhecido).toBe(true);
    expect(assinar).toHaveBeenCalledTimes(1);
  });

  it('fechar a edição depois de resultado desconhecido relê o PGR e a assinatura, sem repetir o salvamento', async () => {
    atualizar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    s.abrirEdicao();
    await s.salvarEdicao(formulario);
    const leiturasAntes = obter.mock.calls.length;
    const situacoesAntes = situacao.mock.calls.length;
    s.fecharEdicao();
    expect(obter).toHaveBeenCalledTimes(leiturasAntes + 1);
    expect(situacao).toHaveBeenCalledTimes(situacoesAntes + 1);
    expect(atualizar).toHaveBeenCalledTimes(1);
  });
});
