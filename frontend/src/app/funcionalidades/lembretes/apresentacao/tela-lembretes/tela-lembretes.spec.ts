import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApagarLembreteUseCase,
  CarregarLembretesUseCase,
  ConcluirLembreteUseCase,
  CriarLembreteUseCase,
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

describe('TelaLembretes', () => {
  const carregar =
    vi.fn<() => Promise<{ abertos: Lembrete[]; concluidos: Lembrete[] }>>();
  const criar =
    vi.fn<(n: { titulo: string; venceEm: string }) => Promise<Lembrete>>();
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
    return { fixture, elemento, botao };
  };

  beforeEach(() => {
    carregar.mockReset();
    criar.mockReset();
    concluir.mockReset();
    reabrir.mockReset();
    apagar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CarregarLembretesUseCase, useValue: { executar: carregar } },
        { provide: CriarLembreteUseCase, useValue: { executar: criar } },
        { provide: ConcluirLembreteUseCase, useValue: { executar: concluir } },
        { provide: ReabrirLembreteUseCase, useValue: { executar: reabrir } },
        { provide: ApagarLembreteUseCase, useValue: { executar: apagar } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('mostra o esqueleto enquanto carrega', async () => {
    carregar.mockReturnValue(new Promise(() => {}));
    const { elemento } = await montar();
    expect(elemento.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('agrupa em atrasados, hoje, próximos e concluídos', async () => {
    carregar.mockResolvedValue({
      abertos: [
        lembrete({ id: 'a' }),
        lembrete({
          id: 'b',
          titulo: 'Ligar hoje',
          atrasado: false,
          diasAteVencer: 0,
        }),
        lembrete({
          id: 'c',
          titulo: 'Contrato',
          atrasado: false,
          diasAteVencer: 2,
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
    const { elemento } = await montar();
    const titulos = [...elemento.querySelectorAll('h2')].map((h) =>
      h.textContent?.replace('.', '').trim(),
    );
    expect(titulos).toEqual(['Atrasados', 'Hoje', 'Próximos', 'Concluídos']);
    expect(elemento.textContent).toContain('Venceu em 01/12/2026.');
    expect(elemento.textContent).toContain('Vence em 2 dias.');
  });

  it('sem nenhum lembrete mostra o vazio', async () => {
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('Nenhum lembrete por aqui.');
  });

  it('erro mostra a mensagem com tentar de novo', async () => {
    carregar.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { elemento, botao, fixture } = await montar();
    expect(elemento.textContent).toContain(
      'Não deu para carregar os lembretes. Tente de novo.',
    );
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    botao('Tentar de novo')?.click();
    await fixture.whenStable();
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it('criar sem texto não chama a API e mostra o erro', async () => {
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    const { botao, fixture, elemento } = await montar();
    botao('Novo lembrete')?.click();
    fixture.detectChanges();
    botao('Criar lembrete')?.click();
    fixture.detectChanges();
    expect(criar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Escreva o que precisa ser feito.');
  });

  it('criar com texto chama a API com a data padrão de hoje', async () => {
    carregar.mockResolvedValue({ abertos: [], concluidos: [] });
    criar.mockResolvedValue(lembrete({ id: 'novo' }));
    const { botao, fixture, elemento } = await montar();
    botao('Novo lembrete')?.click();
    fixture.detectChanges();
    const campo = elemento.querySelector<HTMLInputElement>('#lembrete-titulo');
    if (!campo) throw new Error('sem campo de título');
    campo.value = '  Cobrar RG  ';
    campo.dispatchEvent(new Event('input'));
    botao('Criar lembrete')?.click();
    await fixture.whenStable();
    const enviado = criar.mock.calls[0]?.[0];
    expect(enviado?.titulo).toBe('Cobrar RG');
    expect(enviado?.venceEm).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('concluir chama a API do item aberto', async () => {
    carregar.mockResolvedValue({ abertos: [lembrete({})], concluidos: [] });
    concluir.mockResolvedValue(lembrete({ situacao: 'CONCLUIDO' }));
    const { botao, fixture } = await montar();
    botao('Concluir Cobrar RG da Ana')?.click();
    await fixture.whenStable();
    expect(concluir).toHaveBeenCalledWith('l1');
  });

  it('apagar pede confirmação e Voltar não chama a API', async () => {
    carregar.mockResolvedValue({ abertos: [lembrete({})], concluidos: [] });
    const { botao, fixture, elemento } = await montar();
    botao('Apagar Cobrar RG da Ana')?.click();
    fixture.detectChanges();
    expect(apagar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Não dá para desfazer.');
    botao('Voltar')?.click();
    fixture.detectChanges();
    expect(apagar).not.toHaveBeenCalled();
  });

  it('403 ao apagar mostra a mensagem da API', async () => {
    carregar.mockResolvedValue({ abertos: [lembrete({})], concluidos: [] });
    apagar.mockRejectedValue({
      status: 403,
      mensagem: 'Só quem criou o lembrete ou um administrador apaga.',
    });
    const { botao, fixture, elemento } = await montar();
    botao('Apagar Cobrar RG da Ana')?.click();
    fixture.detectChanges();
    botao('Apagar lembrete')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(elemento.textContent).toContain(
      'Só quem criou o lembrete ou um administrador apaga.',
    );
  });
});
