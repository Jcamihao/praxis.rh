import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import { AprovarDocumentoUseCase } from '../../aplicacao/aprovar-documento.use-case';
import { BaixarDocumentoUseCase } from '../../aplicacao/baixar-documento.use-case';
import { CancelarAdmissaoUseCase } from '../../aplicacao/cancelar-admissao.use-case';
import { ExportarAdmissaoUseCase } from '../../aplicacao/exportar-admissao.use-case';
import { GerarNovoLinkUseCase } from '../../aplicacao/gerar-novo-link.use-case';
import { MarcarIlegivelUseCase } from '../../aplicacao/marcar-ilegivel.use-case';
import { ObterAdmissaoUseCase } from '../../aplicacao/obter-admissao.use-case';
import type { AdmissaoDetalhe } from '../../dominio/admissao-detalhe';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { TelaDetalheAdmissao } from './tela-detalhe-admissao';

const admissao = (extra: Partial<AdmissaoDetalhe> = {}): AdmissaoDetalhe => ({
  id: 'a1',
  empresaNome: 'Acme Ltda',
  pessoaNome: 'Maria Teste',
  cargo: 'Auxiliar',
  dataInicio: '2026-12-15',
  status: 'COMPLETA',
  diasAteInicio: 12,
  pendentes: 0,
  paraConferir: 0,
  empresaClienteId: 'e1',
  pessoa: {
    id: 'p1',
    nome: 'Maria Teste',
    cpf: '52998224725',
    rg: null,
    nascimento: '1990-05-17',
    endereco: null,
    telefone: null,
  },
  documentos: [
    {
      id: 'd1',
      tipo: 'CPF',
      obrigatorio: true,
      status: 'ENVIADO',
      mime: 'application/pdf',
      tamanho: 183042,
      enviadoEm: '2026-12-02T12:00:00.000Z',
    },
  ],
  linksGerados: 2,
  exportadoEm: null,
  ...extra,
});

const erroApi = (status: number, extra: Record<string, unknown> = {}) =>
  Object.assign(new Error('falha'), { status, mensagem: 'falha', ...extra });

describe('TelaDetalheAdmissao', () => {
  const obter = vi.fn();
  const aprovar = vi.fn();
  const ilegivel = vi.fn();
  const baixar = vi.fn();
  const novoLink = vi.fn();
  const cancelar = vi.fn();
  const exportar = vi.fn();
  const salvar = vi.fn();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaDetalheAdmissao);
    const elemento = fixture.nativeElement as HTMLElement;
    const estabilizar = async () => {
      for (let i = 0; i < 5; i++) await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    const botao = (texto: string) =>
      [...elemento.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
        (b.textContent ?? '').trim().startsWith(texto),
      );
    const clicar = async (texto: string) => {
      botao(texto)!.click();
      await estabilizar();
    };
    fixture.detectChanges();
    await estabilizar();
    return {
      elemento,
      estabilizar,
      botao,
      clicar,
      texto: () => elemento.textContent ?? '',
    };
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    for (const mock of [
      obter,
      aprovar,
      ilegivel,
      baixar,
      novoLink,
      cancelar,
      exportar,
      salvar,
    ]) {
      mock.mockReset();
    }
    obter.mockResolvedValue(admissao());
    TestBed.configureTestingModule({
      imports: [TelaDetalheAdmissao],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'a1' }) } },
        },
        { provide: ObterAdmissaoUseCase, useValue: { executar: obter } },
        { provide: AprovarDocumentoUseCase, useValue: { executar: aprovar } },
        { provide: MarcarIlegivelUseCase, useValue: { executar: ilegivel } },
        { provide: BaixarDocumentoUseCase, useValue: { executar: baixar } },
        { provide: GerarNovoLinkUseCase, useValue: { executar: novoLink } },
        { provide: CancelarAdmissaoUseCase, useValue: { executar: cancelar } },
        { provide: ExportarAdmissaoUseCase, useValue: { executar: exportar } },
        { provide: ServicoDownload, useValue: { salvar } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    await TestBed.compileComponents();
  });

  afterEach(() => vi.useRealTimers());

  it('mostra dados da pessoa e status com o texto de TELAS-R1', async () => {
    const t = await montar();

    expect(obter).toHaveBeenCalledWith('a1');
    expect(t.texto()).toContain('Maria Teste');
    expect(t.texto()).toContain('Admissão completa. Falta exportar.');
    expect(t.texto()).toContain('Ainda não preenchido');
    expect(t.texto()).toContain('15/12/2026');
  });

  it('erro 404 na carga mostra a mensagem de não encontrada', async () => {
    obter.mockRejectedValue(erroApi(404));
    const t = await montar();

    expect(t.texto()).toContain(
      'Não achamos esta admissão. Volte para a lista.',
    );
  });

  it('aprovar com clique duplo faz uma só chamada', async () => {
    obter.mockResolvedValue(admissao({ status: 'EM_CONFERENCIA' }));
    aprovar.mockReturnValue(new Promise(() => undefined));
    const t = await montar();

    t.botao('Aprovar')!.click();
    t.botao('Aprovar')!.click();
    await t.estabilizar();

    expect(aprovar).toHaveBeenCalledTimes(1);
    expect(aprovar).toHaveBeenCalledWith('a1', 'd1');
  });

  it('exportar COMPLETA abre o aviso e só exporta depois de confirmar', async () => {
    exportar.mockResolvedValue({
      conteudo: new Blob(['csv']),
      nomeArquivo: 'admissao-a1.csv',
    });
    obter.mockResolvedValueOnce(admissao()).mockResolvedValue(
      admissao({
        status: 'EXPORTADA',
        exportadoEm: '2026-12-03T12:00:00.000Z',
      }),
    );
    const t = await montar();

    await t.clicar('Exportar CSV');
    expect(t.texto()).toContain(
      'O arquivo sai com CPF, RG e endereço em texto aberto.',
    );
    expect(exportar).not.toHaveBeenCalled();

    await t.clicar('Baixar CSV');
    expect(exportar).toHaveBeenCalledTimes(1);
    expect(salvar).toHaveBeenCalledWith(expect.any(Blob), 'admissao-a1.csv');
    expect(t.texto()).toContain('Exportada em');
  });

  it('EXPORTADA baixa de novo sem aviso e fecha conferência e novo link', async () => {
    obter.mockResolvedValue(
      admissao({
        status: 'EXPORTADA',
        exportadoEm: '2026-12-03T12:00:00.000Z',
      }),
    );
    exportar.mockResolvedValue({
      conteudo: new Blob(['csv']),
      nomeArquivo: 'admissao-a1.csv',
    });
    const t = await montar();

    expect(t.botao('Gerar novo link')).toBeUndefined();
    expect(t.botao('Cancelar admissão')).toBeUndefined();
    expect(t.botao('Aprovar')).toBeUndefined();
    expect(t.texto()).toContain('Admissão fechada');

    await t.clicar('Baixar de novo');
    expect(t.texto()).not.toContain('O arquivo sai com CPF');
    expect(exportar).toHaveBeenCalledTimes(1);
  });

  it('429 na exportação desativa o botão pela espera de Retry-After', async () => {
    obter.mockResolvedValue(
      admissao({
        status: 'EXPORTADA',
        exportadoEm: '2026-12-03T12:00:00.000Z',
      }),
    );
    exportar.mockRejectedValue(erroApi(429, { retryAfterSegundos: 3 }));
    const t = await montar();

    await t.clicar('Baixar de novo');
    expect(t.botao('Baixar de novo')!.disabled).toBe(true);
    expect(t.texto()).toContain('Tente de novo em 3 s.');

    await vi.advanceTimersByTimeAsync(3000);
    await t.estabilizar();
    expect(t.botao('Baixar de novo')!.disabled).toBe(false);
  });

  it('409 ao exportar recarrega a admissão e mostra a mensagem', async () => {
    obter
      .mockResolvedValueOnce(admissao())
      .mockResolvedValue(admissao({ status: 'CANCELADA' }));
    exportar.mockRejectedValue(
      erroApi(409, { mensagem: 'admissao nao esta completa' }),
    );
    const t = await montar();

    await t.clicar('Exportar CSV');
    await t.clicar('Baixar CSV');

    expect(t.texto()).toContain(
      'Esta admissão mudou. Recarregamos a versão atual.',
    );
    expect(t.texto()).toContain('Admissão cancelada.');
  });

  it('cancelar é em duas etapas: texto, depois confirmação', async () => {
    obter.mockResolvedValue(admissao({ status: 'EM_CONFERENCIA' }));
    cancelar.mockResolvedValue(admissao({ status: 'CANCELADA' }));
    const t = await montar();

    await t.clicar('Cancelar admissão');
    expect(t.texto()).toContain('será cancelada.');
    await t.clicar('Continuar');
    expect(t.texto()).toContain(
      'Tem certeza? O link do candidato para de funcionar.',
    );

    const dialogo = t.elemento.querySelector('prax-dialogo-cancelamento')!;
    [...dialogo.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Cancelar admissão')!
      .click();
    await t.estabilizar();
    expect(cancelar).toHaveBeenCalledWith('a1');
  });

  it('gerar novo link mostra a mensagem com o link e o contador atualizado', async () => {
    obter
      .mockResolvedValueOnce(admissao({ status: 'EM_CONFERENCIA' }))
      .mockResolvedValue(
        admissao({ status: 'EM_CONFERENCIA', linksGerados: 3 }),
      );
    novoLink.mockResolvedValue({
      token: 'TOKEN',
      linkExpiraEm: '2026-12-08T12:00:00.000Z',
    });
    const t = await montar();

    await t.clicar('Gerar novo link');

    expect(novoLink).toHaveBeenCalledWith('a1');
    expect(t.elemento.querySelector('textarea')?.value).toContain(
      `${window.location.origin}/admissao/TOKEN`,
    );
    expect(t.texto()).toContain('3 links gerados');
  });

  it('falha ao recarregar depois de gerar link não desfaz o link mostrado', async () => {
    obter
      .mockResolvedValueOnce(admissao({ status: 'EM_CONFERENCIA' }))
      .mockRejectedValue(erroApi(500));
    novoLink.mockResolvedValue({
      token: 'TOKEN',
      linkExpiraEm: '2026-12-08T12:00:00.000Z',
    });
    const t = await montar();

    await t.clicar('Gerar novo link');

    expect(t.elemento.querySelector('textarea')?.value).toContain(
      `${window.location.origin}/admissao/TOKEN`,
    );
    expect(t.texto()).not.toContain('Não deu para concluir. Tente de novo.');
  });

  it('exportadoEm nulo não mostra data inválida', async () => {
    obter.mockResolvedValue(
      admissao({ status: 'EXPORTADA', exportadoEm: null }),
    );
    const t = await montar();

    expect(t.texto()).not.toContain('Invalid Date');
    expect(t.texto()).not.toContain('Exportada em');
  });

  it('429 de aprovar não mostra a mensagem de exportação e espera só o próprio botão', async () => {
    obter.mockResolvedValue(admissao({ status: 'EM_CONFERENCIA' }));
    aprovar.mockRejectedValue(erroApi(429, { retryAfterSegundos: 30 }));
    const t = await montar();

    await t.clicar('Aprovar');

    expect(t.texto()).not.toContain('exportou muitas vezes');
    expect(t.texto()).toContain('Tente de novo em 30 s.');
    expect(t.botao('Aprovar')!.disabled).toBe(true);
  });

  describe('cartão de checklist (módulo DP)', () => {
    const ligarDp = (modulos: string[]) => {
      TestBed.inject(SessaoStore).definir({
        id: 'u1',
        nome: 'Ana',
        email: 'ana@exemplo.com.br',
        papel: 'ADMIN',
        escritorio: { id: 'es1', nome: 'Escritório' },
        modulos,
      });
    };

    it('sem o módulo DP a admissão não muda: nada de checklist', async () => {
      ligarDp(['ADMISSAO']);
      const t = await montar();
      await vi.advanceTimersByTimeAsync(500);
      await t.estabilizar();

      expect(t.texto()).not.toContain('Checklist de admissão');
      expect(
        t.elemento.querySelector('prax-cartao-checklist-admissao'),
      ).toBeNull();
    });

    it('com o módulo DP e admissão completa mostra o cartão', async () => {
      ligarDp(['ADMISSAO', 'DP']);
      const t = await montar();
      await vi.waitFor(async () => {
        await t.estabilizar();
        expect(
          t.elemento.querySelector('prax-cartao-checklist-admissao'),
        ).not.toBeNull();
      });

      expect(t.texto()).toContain('Checklist de admissão');
      expect(
        t.elemento.querySelector('prax-cartao-checklist-admissao'),
      ).not.toBeNull();
      TestBed.inject(HttpTestingController).expectOne(
        (req) => req.url === '/dp/checklists',
      );
    });

    it('admissão ainda não concluída mostra o texto de espera, sem o cartão', async () => {
      ligarDp(['ADMISSAO', 'DP']);
      obter.mockResolvedValue(admissao({ status: 'EM_CONFERENCIA' }));
      const t = await montar();
      await vi.advanceTimersByTimeAsync(500);
      await t.estabilizar();

      expect(t.texto()).toContain(
        'O checklist aparece quando a admissão é concluída.',
      );
      expect(
        t.elemento.querySelector('prax-cartao-checklist-admissao'),
      ).toBeNull();
    });

    it('admissão cancelada não mostra a seção', async () => {
      ligarDp(['ADMISSAO', 'DP']);
      obter.mockResolvedValue(admissao({ status: 'CANCELADA' }));
      const t = await montar();
      await t.estabilizar();

      expect(t.texto()).not.toContain('Checklist de admissão');
    });
  });
});
