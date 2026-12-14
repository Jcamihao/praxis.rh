/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  AnexarAsoUseCase,
  AssinarAsoUseCase,
  BaixarAnexoAsoUseCase,
  ListarAsosUseCase,
  ObterAsoUseCase,
  ObterSituacaoAssinaturaAsoUseCase,
  RegistrarAsoUseCase,
} from '../../aplicacao/asos.use-cases';
import { PessoasDoDp } from '../../aplicacao/pessoas-do-dp';
import type { AssinaturaDto } from '../../dominio/assinatura';
import type { AsoDto } from '../../dominio/aso';
import type { FormularioAso } from '../../dominio/formularios/formulario-aso';
import { TelaDpAsoService } from './tela-dp-aso.service';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

const pessoas = {
  porVinculo: new Map([
    [
      'v1',
      {
        pessoaId: 'p1',
        nome: 'Ana Souza',
        cargo: 'Analista',
        empresaClienteId: 'e1',
      },
    ],
  ]),
  nomeDaEmpresa: new Map([['e1', 'Acme']]),
};

const dto = (extra: Partial<AsoDto> = {}): AsoDto => ({
  id: 'a1',
  vinculoId: 'v1',
  tipo: 'PERIODICO',
  realizadaEm: '2025-12-16',
  resultado: 'APTO',
  emissor: 'Dra. Paula',
  observacao: 'Sem restrição.',
  arquivoId: null,
  corrigida: false,
  corrigindoId: null,
  ...extra,
});

const recibo = {
  id: 's1',
  valida: true,
  assinadoPorNome: 'Marina',
} as AssinaturaDto;

const formulario: FormularioAso = {
  vinculoId: 'v1',
  tipo: 'PERIODICO',
  realizadaEm: '17/12/2025',
  resultado: 'INAPTO',
  emissor: ' Dra. Paula ',
  observacao: '',
};

describe('TelaDpAsoService', () => {
  let obter: ReturnType<typeof vi.fn>;
  let situacao: ReturnType<typeof vi.fn>;
  let listar: ReturnType<typeof vi.fn>;
  let registrar: ReturnType<typeof vi.fn>;
  let anexar: ReturnType<typeof vi.fn>;
  let baixar: ReturnType<typeof vi.fn>;
  let assinar: ReturnType<typeof vi.fn>;
  let salvarArquivo: ReturnType<typeof vi.fn>;

  function servico(admin = true): TelaDpAsoService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpAsoService,
        { provide: ObterAsoUseCase, useValue: { executar: obter } },
        {
          provide: ObterSituacaoAssinaturaAsoUseCase,
          useValue: { executar: situacao },
        },
        { provide: ListarAsosUseCase, useValue: { executar: listar } },
        { provide: RegistrarAsoUseCase, useValue: { executar: registrar } },
        { provide: AnexarAsoUseCase, useValue: { executar: anexar } },
        { provide: BaixarAnexoAsoUseCase, useValue: { executar: baixar } },
        { provide: AssinarAsoUseCase, useValue: { executar: assinar } },
        { provide: PessoasDoDp, useValue: { carregar: async () => pessoas } },
        { provide: ServicoDownload, useValue: { salvar: salvarArquivo } },
        { provide: SessaoStore, useValue: { ehAdmin: () => admin } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'a1' }) } },
        },
      ],
    });
    return TestBed.inject(TelaDpAsoService);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    obter = vi.fn(async () => dto());
    situacao = vi.fn(async () => ({ hashAtual: HASH_A, assinatura: null }));
    listar = vi.fn(async () => ({
      itens: [
        {
          ...dto(),
          derive: {
            venceEm: '2026-12-16',
            adiadoPara: null,
            causaAdiamento: null,
          },
        },
      ],
      ilegiveis: 0,
    }));
    registrar = vi.fn(async () => dto({ id: 'a2', corrigindoId: 'a1' }));
    anexar = vi.fn(async () => ({ arquivoId: 'f1' }));
    baixar = vi.fn(async () => new Blob(['x'], { type: 'application/pdf' }));
    assinar = vi.fn(async () => recibo);
    salvarArquivo = vi.fn();
  });

  afterEach(() => vi.useRealTimers());

  it('carrega o ASO com pessoa, validade e estado da assinatura', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.carregando()).toBe(false);
    expect(s.nome()).toBe('Ana Souza');
    expect(s.pessoaEVinculo()).toBe('Ana Souza · Analista · Acme');
    expect(s.tipo()).toBe('Periódico');
    expect(s.realizadaEm()).toBe('16/12/2025');
    expect(s.validade()).toMatchObject({ data: '16/12/2026' });
    expect(s.validade()?.urgencia.texto).toBe('Vence em 2 dias');
    expect(s.situacao()).toEqual({ hashAtual: HASH_A, assinatura: null });
    expect(s.erroAssinatura()).toBe(false);
  });

  it('ASO inexistente mostra "ASO não encontrado."', async () => {
    obter.mockRejectedValue({ status: 404, mensagem: 'aso nao encontrado' });
    const s = servico();
    await s.iniciar();
    expect(s.erro()).toBe('ASO não encontrado.');
  });

  it('falha só na assinatura não derruba a tela: avisa e deixa tentar de novo', async () => {
    situacao.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const s = servico();
    await s.iniciar();
    expect(s.erro()).toBeNull();
    expect(s.erroAssinatura()).toBe(true);
    await s.recarregarAssinatura();
    expect(s.erroAssinatura()).toBe(false);
  });

  it('ASO corrigido acha o ASO novo pela lista do vínculo e não tem validade', async () => {
    obter.mockResolvedValue(dto({ corrigida: true }));
    listar.mockResolvedValue({
      itens: [
        {
          ...dto({ id: 'a2', corrigindoId: 'a1' }),
          derive: {
            venceEm: '2026-12-20',
            adiadoPara: null,
            causaAdiamento: null,
          },
        },
      ],
      ilegiveis: 0,
    });
    const s = servico();
    await s.iniciar();
    expect(s.corrigido()).toBe(true);
    expect(s.corrigidoPorId()).toBe('a2');
    expect(s.validade()).toBeNull();
  });

  it('corrige: manda corrigindoId, marca como corrigido e guarda o id do novo', async () => {
    const s = servico();
    await s.iniciar();
    s.abrirModal('corrigir');
    await s.corrigirAso(formulario);
    expect(registrar).toHaveBeenCalledWith({
      vinculoId: 'v1',
      tipo: 'PERIODICO',
      realizadaEm: '2025-12-17',
      resultado: 'INAPTO',
      emissor: 'Dra. Paula',
      corrigindoId: 'a1',
    });
    expect(s.corrigido()).toBe(true);
    expect(s.corrigidoPorId()).toBe('a2');
    expect(s.modal()).toBeNull();
    expect(s.aviso()).toBe('ASO corrigido. O anterior ficou guardado.');
  });

  it('correção com falha de rede não repete e pede para conferir', async () => {
    registrar.mockRejectedValue({ status: 502, mensagem: 'x' });
    const s = servico();
    await s.iniciar();
    s.abrirModal('corrigir');
    await s.corrigirAso(formulario);
    expect(s.avisoModal()?.desconhecido).toBe(true);
    expect(s.modal()).toBe('corrigir');
    expect(s.corrigido()).toBe(false);
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('anexa: o recibo troca o arquivo e a assinatura é relida (o conteúdo assinável mudou)', async () => {
    const s = servico();
    await s.iniciar();
    situacao.mockResolvedValue({ hashAtual: HASH_B, assinatura: null });
    s.abrirModal('anexar');
    await s.anexarArquivo('JVBERg==');
    expect(anexar).toHaveBeenCalledWith('a1', 'JVBERg==');
    expect(s.temAnexo()).toBe(true);
    expect(s.modal()).toBeNull();
    expect(s.aviso()).toBe('Anexo salvo.');
    expect(s.situacao()?.hashAtual).toBe(HASH_B);
  });

  it('erro do servidor ao anexar fica no modal, traduzido', async () => {
    anexar.mockRejectedValue({
      status: 422,
      mensagem: 'tipo de arquivo nao aceito',
    });
    const s = servico();
    await s.iniciar();
    s.abrirModal('anexar');
    await s.anexarArquivo('AAAA');
    expect(s.avisoModal()?.titulo).toBe('Tipo de arquivo não aceito.');
    expect(s.modal()).toBe('anexar');
  });

  it('baixa o anexo pelo serviço de download; 404 vira "Anexo não encontrado."', async () => {
    const s = servico();
    await s.iniciar();
    await s.baixar();
    expect(salvarArquivo).toHaveBeenCalledWith(expect.any(Blob), 'aso-a1.pdf');
    baixar.mockRejectedValue({ status: 404, mensagem: 'x' });
    await s.baixar();
    expect(s.avisoAnexo()).toBe('Anexo não encontrado.');
    baixar.mockRejectedValue({ status: 500, mensagem: 'x' });
    await s.baixar();
    expect(s.avisoAnexo()).toBe('Não deu para baixar o anexo. Tente de novo.');
  });

  it('o resumo da assinatura traz o conteúdo assinável da versão atual', async () => {
    const s = servico();
    await s.iniciar();
    expect(s.resumoParaAssinar()).toEqual([
      { rotulo: 'Pessoa', valor: 'Ana Souza' },
      { rotulo: 'Tipo', valor: 'Periódico' },
      { rotulo: 'Data', valor: '16/12/2025' },
      { rotulo: 'Resultado', valor: 'Apto' },
      { rotulo: 'Emissor', valor: 'Dra. Paula' },
      { rotulo: 'Observação', valor: 'Sem restrição.' },
      { rotulo: 'Anexo', valor: 'Sem anexo' },
    ]);
  });

  it('assina com o hash visto e mostra o recibo sem reler', async () => {
    const s = servico();
    await s.iniciar();
    s.fluxoAssinatura.abrir();
    await s.fluxoAssinatura.confirmar();
    expect(assinar).toHaveBeenCalledWith('a1', HASH_A);
    expect(s.situacao()).toEqual({ hashAtual: HASH_A, assinatura: recibo });
    expect(s.fluxoAssinatura.mensagem()).toBe('ASO assinado.');
    expect(situacao).toHaveBeenCalledTimes(1);
  });

  it('conteúdo mudou desde a leitura: relê ASO e hash e volta ao resumo atualizado', async () => {
    const s = servico();
    await s.iniciar();
    assinar.mockRejectedValueOnce({
      status: 409,
      mensagem: 'conteudo mudou desde a leitura',
    });
    obter.mockResolvedValue(dto({ emissor: 'Dra. Paula, CRM-SP 123457' }));
    situacao.mockResolvedValue({ hashAtual: HASH_B, assinatura: null });
    s.fluxoAssinatura.abrir();
    await s.fluxoAssinatura.confirmar();
    expect(s.fluxoAssinatura.modalAberto()).toBe(true);
    expect(s.fluxoAssinatura.aviso()?.titulo).toBe(
      'Conteúdo mudou desde a leitura.',
    );
    expect(s.resumoParaAssinar()).toContainEqual({
      rotulo: 'Emissor',
      valor: 'Dra. Paula, CRM-SP 123457',
    });
    await s.fluxoAssinatura.confirmar();
    expect(assinar).toHaveBeenLastCalledWith('a1', HASH_B);
  });

  it('já assinado: relê e mostra o estado assinado', async () => {
    const s = servico();
    await s.iniciar();
    assinar.mockRejectedValueOnce({
      status: 409,
      mensagem: 'conteudo ja assinado',
    });
    situacao.mockResolvedValue({
      hashAtual: HASH_A,
      assinatura: { ...recibo, hashConteudo: HASH_A },
    });
    s.fluxoAssinatura.abrir();
    await s.fluxoAssinatura.confirmar();
    expect(s.fluxoAssinatura.modalAberto()).toBe(false);
    expect(s.situacao()?.assinatura).not.toBeNull();
  });

  it('assinatura com falha de rede não reenvia sozinha', async () => {
    assinar.mockRejectedValue({ status: 0, mensagem: 'rede' });
    const s = servico();
    await s.iniciar();
    s.fluxoAssinatura.abrir();
    await s.fluxoAssinatura.confirmar();
    expect(s.fluxoAssinatura.aviso()?.desconhecido).toBe(true);
    expect(assinar).toHaveBeenCalledTimes(1);
  });

  it('expõe o papel da sessão', async () => {
    expect(servico(false).ehAdmin()).toBe(false);
  });

  it('fechar depois de correção desconhecida relê o ASO e a assinatura, sem repetir a correção', async () => {
    registrar.mockRejectedValue({ status: 502, mensagem: 'x' });
    const s = servico();
    await s.iniciar();
    s.abrirModal('corrigir');
    await s.corrigirAso(formulario);
    const leiturasAntes = obter.mock.calls.length;
    const situacoesAntes = situacao.mock.calls.length;
    s.fecharModal();
    expect(obter).toHaveBeenCalledTimes(leiturasAntes + 1);
    expect(situacao).toHaveBeenCalledTimes(situacoesAntes + 1);
    expect(registrar).toHaveBeenCalledTimes(1);
  });
});
