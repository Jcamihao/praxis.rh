import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PessoasDoDp } from '../../../dp/aplicacao/pessoas-do-dp';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import type { Perfil } from '../../../auth/dominio/perfil';
import {
  ApagarLembreteUseCase,
  CarregarLembretesUseCase,
  ConcluirLembreteUseCase,
  CriarLembreteUseCase,
  EditarLembreteUseCase,
  ReabrirLembreteUseCase,
} from '../../aplicacao/lembretes.use-cases';
import type { Lembrete } from '../../dominio/lembrete';
import { TelaLembretes } from './tela-lembretes';

const lembrete = (extra: Partial<Lembrete>): Lembrete => ({
  id: 'l1',
  titulo: 'Cobrar RG da Ana',
  venceEm: '2026-12-01',
  admissaoId: null,
  situacao: 'ABERTO',
  atrasado: true,
  diasAteVencer: -4,
  criadoEm: '2026-11-30T10:00:00.000Z',
  concluidoEm: null,
  ...extra,
});

/** Espera os mocks resolverem sem esperar o timer do toast (whenStable esperaria os 3,6 s). */
const assentar = async (fixture: ComponentFixture<unknown>) => {
  await new Promise((resolve) => setTimeout(resolve, 20));
  fixture.detectChanges();
};

describe('TelaLembretes', () => {
  const carregar =
    vi.fn<() => Promise<{ abertos: Lembrete[]; concluidos: Lembrete[] }>>();
  const criar =
    vi.fn<(n: { titulo: string; venceEm: string }) => Promise<Lembrete>>();
  const editar =
    vi.fn<
      (
        id: string,
        d: { titulo?: string; venceEm?: string },
      ) => Promise<Lembrete>
    >();
  const concluir = vi.fn<(id: string) => Promise<Lembrete>>();
  const reabrir = vi.fn<(id: string) => Promise<Lembrete>>();
  const apagar = vi.fn<(id: string) => Promise<void>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaLembretes);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (rotulo: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) =>
          b.getAttribute('aria-label') === rotulo ||
          (b.textContent ?? '').trim() === rotulo,
      );
    const digitar = (campo: HTMLInputElement, valor: string) => {
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    return { fixture, elemento, botao, digitar };
  };

  beforeEach(() => {
    for (const f of [carregar, criar, editar, concluir, reabrir, apagar]) {
      f.mockReset();
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: PessoasDoDp,
          useValue: { carregar: () => Promise.reject(new Error('sem nomes')) },
        },
        { provide: CarregarLembretesUseCase, useValue: { executar: carregar } },
        { provide: CriarLembreteUseCase, useValue: { executar: criar } },
        { provide: EditarLembreteUseCase, useValue: { executar: editar } },
        { provide: ConcluirLembreteUseCase, useValue: { executar: concluir } },
        { provide: ReabrirLembreteUseCase, useValue: { executar: reabrir } },
        { provide: ApagarLembreteUseCase, useValue: { executar: apagar } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('o bloco de sugeridos do DP só aparece com o módulo DP ligado', async () => {
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    const sessao = TestBed.inject(SessaoStore);
    const perfil: Perfil = {
      id: 'u1',
      nome: 'Ana',
      email: 'ana@escritorio.com',
      papel: 'ANALISTA',
      escritorio: { id: 'e1', nome: 'Escritório' },
      modulos: ['PESSOAS'],
    };
    sessao.definir(perfil);
    expect(
      (await montar()).elemento.querySelector('prax-secao-sugeridos-dp'),
    ).toBeNull();
    sessao.definir({ ...perfil, modulos: ['PESSOAS', 'DP'] });
    expect(
      (await montar()).elemento.querySelector('prax-secao-sugeridos-dp'),
    ).not.toBeNull();
  });

  it('mostra o esqueleto enquanto carrega', async () => {
    carregar.mockReturnValue(new Promise(() => {}));
    const { elemento } = await montar();
    expect(elemento.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('hero traz o texto do design e os números dos três grupos', async () => {
    carregar.mockResolvedValue({
      abertos: [
        lembrete({ id: 'a' }),
        lembrete({ id: 'b', atrasado: false, diasAteVencer: 0 }),
        lembrete({ id: 'c', atrasado: false, diasAteVencer: 2 }),
        lembrete({ id: 'd', atrasado: false, diasAteVencer: 3 }),
      ],
      concluidos: [],
    });
    const { elemento } = await montar();
    expect(elemento.querySelector('.subtitulo')?.textContent).toContain(
      'Tarefas da equipe, com data. Ninguém recebe aviso: os lembretes ficam só nesta tela.',
    );
    const numeros = [...elemento.querySelectorAll('.numeros li')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(numeros).toEqual(['1 atrasados', '1 para hoje', '2 próximos']);
  });

  it('mostra as quatro seções numeradas, mesmo vazias, e concluídos recolhidos', async () => {
    carregar.mockResolvedValue({
      abertos: [
        lembrete({ id: 'a' }),
        lembrete({
          id: 'c',
          titulo: 'Contrato',
          atrasado: false,
          diasAteVencer: 2,
          venceEm: '2026-12-07',
        }),
      ],
      concluidos: [
        lembrete({
          id: 'd',
          titulo: 'Feito',
          situacao: 'CONCLUIDO',
          atrasado: false,
          diasAteVencer: 1,
        }),
      ],
    });
    const { elemento, botao, fixture } = await montar();
    const titulos = [...elemento.querySelectorAll('h2')].map((h) =>
      h.textContent?.replace('.', '').trim(),
    );
    expect(titulos).toEqual(['Atrasados', 'Hoje', 'Próximos', 'Concluídos']);
    const numeros = [...elemento.querySelectorAll('.numero')].map(
      (n) => n.textContent,
    );
    expect(numeros).toEqual(['01', '02', '03', '04']);
    expect(elemento.textContent).toContain('Atrasado há 4 dias');
    expect(elemento.textContent).toContain('Nada para hoje.');
    expect(elemento.textContent).toContain('1 com a data vencida.');
    expect(elemento.textContent).not.toContain('Feito');
    botao('Mostrar 1 concluídos')?.click();
    fixture.detectChanges();
    expect(elemento.textContent).toContain('Feito');
    expect(botao('Esconder concluídos')).toBeDefined();
  });

  it('sem nenhum lembrete mostra o vazio do design', async () => {
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('Nenhum lembrete. Crie o primeiro.');
  });

  it('erro mostra a mensagem com tentar de novo', async () => {
    carregar.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { elemento, botao, fixture } = await montar();
    expect(elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Não deu para carregar os lembretes. Tente de novo.',
    );
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    botao('Tentar de novo')?.click();
    await assentar(fixture);
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it('criar sem texto nem data não chama a API e mostra os erros nos campos', async () => {
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    const { botao, fixture, elemento } = await montar();
    botao('Novo lembrete')?.click();
    fixture.detectChanges();
    botao('Criar lembrete')?.click();
    fixture.detectChanges();
    expect(criar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Escreva o lembrete.');
    expect(elemento.textContent).toContain('Informe a data.');
  });

  it('data inexistente mostra o erro do design', async () => {
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    const { botao, fixture, elemento, digitar } = await montar();
    botao('Novo lembrete')?.click();
    fixture.detectChanges();
    digitar(elemento.querySelector('#lembrete-titulo')!, 'Ligar');
    digitar(elemento.querySelector('#lembrete-data')!, '31022026');
    botao('Criar lembrete')?.click();
    fixture.detectChanges();
    expect(criar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Data inválida. Use dd/mm/aaaa.');
  });

  it('criar com texto e data manda título limpo e data ISO', async () => {
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    criar.mockResolvedValue(lembrete({ id: 'novo' }));
    const { botao, fixture, elemento, digitar } = await montar();
    botao('Novo lembrete')?.click();
    fixture.detectChanges();
    digitar(elemento.querySelector('#lembrete-titulo')!, '  Cobrar RG  ');
    digitar(elemento.querySelector('#lembrete-data')!, '10122026');
    expect(
      elemento.querySelector<HTMLInputElement>('#lembrete-data')?.value,
    ).toBe('10/12/2026');
    botao('Criar lembrete')?.click();
    await assentar(fixture);
    expect(criar).toHaveBeenCalledWith({
      titulo: 'Cobrar RG',
      venceEm: '2026-12-10',
    });
  });

  it('concluir chama a API e o toast Desfazer reabre', async () => {
    carregar.mockResolvedValue({ abertos: [lembrete({})], concluidos: [] });
    concluir.mockResolvedValue(lembrete({ situacao: 'CONCLUIDO' }));
    reabrir.mockResolvedValue(lembrete({}));
    const { botao, fixture, elemento } = await montar();
    elemento.querySelector<HTMLElement>('[role="checkbox"]')?.click();
    await assentar(fixture);
    fixture.detectChanges();
    expect(concluir).toHaveBeenCalledWith('l1');
    expect(elemento.querySelector('.toast')?.textContent).toContain(
      'Lembrete concluído.',
    );
    botao('Desfazer')?.click();
    await assentar(fixture);
    expect(reabrir).toHaveBeenCalledWith('l1');
  });

  it('editar na linha valida e chama a API com título e data ISO', async () => {
    carregar.mockResolvedValue({ abertos: [lembrete({})], concluidos: [] });
    editar.mockResolvedValue(lembrete({}));
    const { botao, fixture, elemento, digitar } = await montar();
    botao('Editar lembrete')?.click();
    fixture.detectChanges();
    const [titulo, data] = [
      ...elemento.querySelectorAll<HTMLInputElement>('.edicao input'),
    ];
    expect(titulo.value).toBe('Cobrar RG da Ana');
    expect(data.value).toBe('01/12/2026');
    digitar(data, '99/99/2026');
    botao('Salvar')?.click();
    fixture.detectChanges();
    expect(editar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Data inválida. Use dd/mm/aaaa.');
    digitar(data, '09/12/2026');
    botao('Salvar')?.click();
    await assentar(fixture);
    expect(editar).toHaveBeenCalledWith('l1', {
      titulo: 'Cobrar RG da Ana',
      venceEm: '2026-12-09',
    });
  });

  it('apagar pede confirmação e Voltar não chama a API', async () => {
    carregar.mockResolvedValue({ abertos: [lembrete({})], concluidos: [] });
    const { botao, fixture, elemento } = await montar();
    botao('Apagar lembrete')?.click();
    fixture.detectChanges();
    expect(apagar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain(
      '“Cobrar RG da Ana” some para toda a equipe.',
    );
    botao('Voltar')?.click();
    fixture.detectChanges();
    expect(apagar).not.toHaveBeenCalled();
  });

  it('403 ao apagar mostra o aviso do design e permite marcar como concluído', async () => {
    carregar.mockResolvedValue({ abertos: [lembrete({})], concluidos: [] });
    apagar.mockRejectedValue({ status: 403, mensagem: 'x' });
    concluir.mockResolvedValue(lembrete({ situacao: 'CONCLUIDO' }));
    const { botao, fixture, elemento } = await montar();
    botao('Apagar lembrete')?.click();
    fixture.detectChanges();
    [...elemento.querySelectorAll('button')]
      .filter((b) => b.textContent?.trim() === 'Apagar lembrete')
      .pop()
      ?.click();
    await assentar(fixture);
    fixture.detectChanges();
    const dialogo = elemento.querySelector('[role="dialog"]');
    expect(dialogo?.textContent).toContain(
      'Você não pode apagar este lembrete',
    );
    expect(dialogo?.textContent).toContain(
      'Só quem criou o lembrete ou o administrador da empresa pode apagar.',
    );
    expect(dialogo?.textContent).toContain(
      'Se ele não serve mais, marque como concluído.',
    );
    botao('Marcar como concluído')?.click();
    await assentar(fixture);
    expect(concluir).toHaveBeenCalledWith('l1');
  });

  it('409 "veio de uma sugestao" troca o Apagar por Concluir no diálogo', async () => {
    carregar.mockResolvedValue({ abertos: [lembrete({})], concluidos: [] });
    apagar.mockRejectedValue({
      status: 409,
      mensagem: 'lembrete veio de uma sugestao: conclua em vez de apagar',
    });
    concluir.mockResolvedValue(lembrete({ situacao: 'CONCLUIDO' }));
    const { botao, fixture, elemento } = await montar();
    botao('Apagar lembrete')?.click();
    fixture.detectChanges();
    [...elemento.querySelectorAll('button')]
      .filter((b) => b.textContent?.trim() === 'Apagar lembrete')
      .pop()
      ?.click();
    await assentar(fixture);
    fixture.detectChanges();
    const dialogo = elemento.querySelector('[role="dialog"]');
    expect(dialogo?.textContent).toContain(
      'Esse lembrete veio de uma sugestão. Conclua em vez de apagar.',
    );
    expect(
      [...(dialogo?.querySelectorAll('button') ?? [])].some(
        (b) => b.textContent?.trim() === 'Apagar lembrete',
      ),
    ).toBe(false);
    botao('Marcar como concluído')?.click();
    await assentar(fixture);
    expect(concluir).toHaveBeenCalledWith('l1');
  });
});
