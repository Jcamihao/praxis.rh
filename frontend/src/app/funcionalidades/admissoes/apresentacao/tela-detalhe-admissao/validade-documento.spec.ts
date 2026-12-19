import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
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
import { DefinirValidadeDocumentoUseCase } from '../../aplicacao/definir-validade-documento.use-case';
import { ExportarAdmissaoUseCase } from '../../aplicacao/exportar-admissao.use-case';
import { GerarNovoLinkUseCase } from '../../aplicacao/gerar-novo-link.use-case';
import { MarcarIlegivelUseCase } from '../../aplicacao/marcar-ilegivel.use-case';
import { ObterAdmissaoUseCase } from '../../aplicacao/obter-admissao.use-case';
import type {
  AdmissaoDetalhe,
  DocumentoAdmissao,
} from '../../dominio/admissao-detalhe';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { TelaDetalheAdmissao } from './tela-detalhe-admissao';

const documento = (
  extra: Partial<DocumentoAdmissao> = {},
): DocumentoAdmissao => ({
  id: 'd1',
  tipo: 'CNH',
  obrigatorio: true,
  status: 'APROVADO',
  mime: 'application/pdf',
  tamanho: 1000,
  enviadoEm: null,
  validade: '2026-12-18',
  ...extra,
});

const admissao = (
  docs: DocumentoAdmissao[],
  status: AdmissaoDetalhe['status'] = 'COMPLETA',
): AdmissaoDetalhe => ({
  id: 'a1',
  empresaNome: 'Padaria Trigo Bom Ltda.',
  pessoaNome: 'Gustavo Reis',
  cargo: 'Estoquista',
  dataInicio: '2026-12-15',
  status,
  diasAteInicio: 12,
  pendentes: 0,
  paraConferir: 0,
  empresaClienteId: 'e1',
  pessoa: {
    id: 'p1',
    nome: 'Gustavo Reis',
    cpf: null,
    rg: null,
    nascimento: null,
    endereco: null,
    telefone: null,
  },
  documentos: docs,
  linksGerados: 0,
  exportadoEm: null,
});

describe('TelaDetalheAdmissao: validade do documento', () => {
  const obter = vi.fn();
  const definir = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    obter.mockReset();
    definir.mockReset();
    TestBed.configureTestingModule({
      imports: [TelaDetalheAdmissao],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'a1' }) } },
        },
        { provide: ObterAdmissaoUseCase, useValue: { executar: obter } },
        {
          provide: DefinirValidadeDocumentoUseCase,
          useValue: { executar: definir },
        },
        { provide: AprovarDocumentoUseCase, useValue: { executar: vi.fn() } },
        { provide: MarcarIlegivelUseCase, useValue: { executar: vi.fn() } },
        { provide: BaixarDocumentoUseCase, useValue: { executar: vi.fn() } },
        { provide: GerarNovoLinkUseCase, useValue: { executar: vi.fn() } },
        { provide: CancelarAdmissaoUseCase, useValue: { executar: vi.fn() } },
        { provide: ExportarAdmissaoUseCase, useValue: { executar: vi.fn() } },
        { provide: ServicoDownload, useValue: { salvar: vi.fn() } },
        { provide: SessaoStore, useValue: { temModulo: () => false } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  async function montar(
    docs: DocumentoAdmissao[],
    status: AdmissaoDetalhe['status'] = 'COMPLETA',
  ) {
    obter.mockResolvedValue(admissao(docs, status));
    const fixture = TestBed.createComponent(TelaDetalheAdmissao);
    const el = fixture.nativeElement as HTMLElement;
    const estabilizar = async () => {
      for (let i = 0; i < 5; i++) await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    fixture.detectChanges();
    await estabilizar();
    const botao = (texto: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
        (b.textContent ?? '').trim().startsWith(texto),
      );
    return { el, fixture, estabilizar, botao };
  }

  it('mostra a validade de cada documento e "Sem validade" para aprovado sem data', async () => {
    const { el } = await montar([
      documento(),
      documento({ id: 'd2', tipo: 'RG', validade: null }),
    ]);
    const linhas = [...el.querySelectorAll('.documento')].map((l) =>
      l.querySelector('.doc-validade')?.textContent?.replace(/\s+/g, ''),
    );
    expect(linhas).toEqual(['Validade18/12/2026', 'ValidadeSemvalidade']);
  });

  it('documento não aprovado mostra travessão e não tem botão de validade', async () => {
    const { el } = await montar([
      documento({ status: 'ENVIADO', validade: null }),
    ]);
    expect(el.querySelector('.doc-valor')?.textContent?.trim()).toBe('—');
    expect(el.textContent).not.toContain('Informar validade');
    expect(el.textContent).not.toContain('Alterar validade');
  });

  it('admissão cancelada não oferece editar validade', async () => {
    const { el } = await montar([documento()], 'CANCELADA');
    expect(el.textContent).not.toContain('Alterar validade');
  });

  it('Alterar validade abre o formulário; salvar manda a data em ISO e atualiza só o documento', async () => {
    definir.mockResolvedValue({
      documentoId: 'd1',
      tipo: 'CNH',
      validade: '2027-01-30',
      diasRestantes: 44,
      situacao: 'A_VENCER',
    });
    const { el, fixture, estabilizar, botao } = await montar([documento()]);
    botao('Alterar validade')!.click();
    await estabilizar();
    const input = el.querySelector<HTMLInputElement>('#validade-d1')!;
    expect(input.value).toBe('18/12/2026');
    input.value = '30/01/2027';
    input.dispatchEvent(new Event('input'));
    (el.querySelector('form.validade-form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await estabilizar();
    expect(definir).toHaveBeenCalledWith('a1', 'd1', '2027-01-30');
    expect(el.querySelector('.doc-valor')?.textContent?.trim()).toBe(
      '30/01/2027',
    );
    expect(el.querySelector('form.validade-form')).toBeNull();
    fixture.detectChanges();
  });

  it('data que não existe não sai da tela', async () => {
    const { el, estabilizar, botao } = await montar([
      documento({ validade: null }),
    ]);
    botao('Informar validade')!.click();
    await estabilizar();
    const input = el.querySelector<HTMLInputElement>('#validade-d1')!;
    input.value = '31/02/2027';
    input.dispatchEvent(new Event('input'));
    (el.querySelector('form.validade-form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await estabilizar();
    expect(definir).not.toHaveBeenCalled();
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'Data inválida. Use dd/mm/aaaa.',
    );
  });

  it('erro "documento nao aprovado" vira a frase da tela, não o texto técnico', async () => {
    definir.mockRejectedValue({
      status: 422,
      mensagem: 'documento nao aprovado',
    });
    const { el, estabilizar, botao } = await montar([documento()]);
    botao('Alterar validade')!.click();
    await estabilizar();
    (el.querySelector('form.validade-form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await estabilizar();
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'O documento ainda não foi aprovado.',
    );
    expect(el.textContent).not.toContain('documento nao aprovado');
  });

  const errosTraduzidos: Array<[number, string, string]> = [
    [400, 'validade invalida', 'Data inválida. Use dd/mm/aaaa.'],
    [
      400,
      'validade anterior ao envio',
      'A validade não pode ser anterior ao dia do envio.',
    ],
    [
      400,
      'validade alem de 20 anos',
      'A validade pode ir no máximo a 20 anos à frente.',
    ],
    [422, 'documento sem arquivo', 'O documento ainda não tem arquivo.'],
    [409, 'admissao cancelada', 'Esta admissão foi cancelada.'],
  ];
  it.each(errosTraduzidos)(
    'erro %i "%s" do servidor vira a frase da tela',
    async (_status, tecnica, frase) => {
      definir.mockRejectedValue({ status: _status, mensagem: tecnica });
      const { el, estabilizar, botao } = await montar([documento()]);
      botao('Alterar validade')!.click();
      await estabilizar();
      (el.querySelector('form.validade-form') as HTMLFormElement).dispatchEvent(
        new Event('submit'),
      );
      await estabilizar();
      expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(frase);
      expect(el.textContent).not.toContain(tecnica);
    },
  );

  it('400 fora do mapa mostra a mensagem do contrato, não a frase genérica', async () => {
    definir.mockRejectedValue({
      status: 400,
      mensagem: 'validade obrigatoria',
    });
    const { el, estabilizar, botao } = await montar([documento()]);
    botao('Alterar validade')!.click();
    await estabilizar();
    (el.querySelector('form.validade-form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await estabilizar();
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'validade obrigatoria',
    );
  });
});
