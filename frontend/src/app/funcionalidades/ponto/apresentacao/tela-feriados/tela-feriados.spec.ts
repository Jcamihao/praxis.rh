import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApagarFeriadoPontoUseCase,
  CriarFeriadoPontoUseCase,
  ListarFeriadosPontoUseCase,
} from '../../aplicacao/configuracao-ponto.use-cases';
import type { FeriadoPonto } from '../../dominio/ponto';
import { TelaFeriados } from './tela-feriados';

/** Hoje nos relógios falsos: dezembro de 2026 → abas 2026 e 2027, como na referência. */
const AGORA = new Date('2026-12-10T15:00:00Z');

describe('TelaFeriados', () => {
  let ano26: FeriadoPonto[];
  let ano27: FeriadoPonto[];
  let proximoId = 0;
  const listar = vi.fn<(ano: number) => Promise<FeriadoPonto[]>>();
  const criar = vi.fn<(f: { dia: string; nome: string }) => Promise<unknown>>();
  const apagar = vi.fn<(id: string) => Promise<void>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaFeriados);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (nome: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === nome,
      );
    const abaAtiva = () =>
      (
        elemento
          .querySelector('[role="tab"][aria-selected="true"]')
          ?.getAttribute('aria-label') ?? ''
      ).trim();
    const digitar = (seletor: string, valor: string) => {
      const campo = elemento.querySelector<HTMLInputElement>(seletor);
      if (!campo) throw new Error('campo ausente ' + seletor);
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    return { fixture, elemento, botao, abaAtiva, digitar };
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AGORA);
    [listar, criar, apagar].forEach((m) => m.mockReset());
    ano26 = [{ id: 'f1', dia: '2026-12-25', nome: 'Natal' }];
    ano27 = [];
    listar.mockImplementation((ano) =>
      Promise.resolve([...(ano === 2026 ? ano26 : ano === 2027 ? ano27 : [])]),
    );
    criar.mockImplementation(({ dia, nome }) => {
      const feriado: FeriadoPonto = { id: `f${++proximoId}`, dia, nome };
      (dia.startsWith('2027') ? ano27 : ano26).push(feriado);
      return Promise.resolve(feriado);
    });
    apagar.mockImplementation((id) => {
      for (const lista of [ano26, ano27]) {
        const i = lista.findIndex((f) => f.id === id);
        if (i >= 0) lista.splice(i, 1);
      }
      return Promise.resolve();
    });
    const usar = (token: unknown, executar: unknown) => ({
      provide: token,
      useValue: { executar },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        usar(ListarFeriadosPontoUseCase, listar),
        usar(CriarFeriadoPontoUseCase, criar),
        usar(ApagarFeriadoPontoUseCase, apagar),
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('hero com título, aviso e abas por ano com contagem', async () => {
    const { elemento } = await montar();
    expect(elemento.querySelector('h1')?.textContent).toContain('Feriados');
    expect(elemento.textContent).toContain(
      'Feriados e dias sem expediente. Valem para o escritório inteiro.',
    );
    expect(elemento.textContent).toContain(
      'Quem trabalhar num feriado ganha crédito no banco de horas.',
    );
    const abas = [...elemento.querySelectorAll('[role="tab"]')].map((t) => ({
      ano: t.getAttribute('aria-label'),
      contagem: t.querySelector('.contador')?.textContent?.trim(),
    }));
    expect(abas).toEqual([
      { ano: 'Feriados de 2026', contagem: '1' },
      { ano: 'Feriados de 2027', contagem: '0' },
    ]);
    expect(montarAbaAtiva(elemento)).toBe('Feriados de 2026');
    expect(listar).toHaveBeenCalledWith(2026);
    expect(listar).toHaveBeenCalledWith(2027);
  });

  it('lista do ano com dia, semana e nome, como na referência', async () => {
    const { elemento } = await montar();
    const linha = elemento.querySelector('.feriado');
    expect(linha?.textContent).toContain('25/12');
    expect(linha?.textContent).toContain('sex');
    expect(linha?.textContent).toContain('Natal');
  });

  it('aba vazia: "Nenhum feriado em 2027. Adicione o primeiro."', async () => {
    const { fixture, elemento } = await montar();
    const abas = elemento.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    abas[1]?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(elemento.textContent).toContain(
      'Nenhum feriado em 2027. Adicione o primeiro.',
    );
  });

  it('recusa data repetida e adiciona um feriado novo, trocando para o ano da data', async () => {
    const { fixture, elemento, botao, abaAtiva, digitar } = await montar();
    digitar('#feriado-dia', '25122026');
    digitar('#feriado-nome', 'Outro');
    botao('Adicionar feriado')?.click();
    fixture.detectChanges();
    expect(criar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Já existe feriado nesta data.');

    digitar('#feriado-dia', '08022027');
    digitar('#feriado-nome', 'Carnaval');
    botao('Adicionar feriado')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(criar).toHaveBeenCalledWith({
      dia: '2027-02-08',
      nome: 'Carnaval',
    });
    // A referência pula para o ano da data recém-criada.
    expect(abaAtiva()).toContain('2027');
    expect(elemento.querySelector('prax-toast')?.textContent).toContain(
      'Feriado adicionado.',
    );
    expect(elemento.querySelector('.feriado')?.textContent).toContain(
      'Carnaval',
    );
  });

  it('remove com toast e Desfazer cadastra o mesmo feriado de volta', async () => {
    const { fixture, elemento } = await montar();
    elemento
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Remover feriado Natal"]',
      )
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(apagar).toHaveBeenCalledWith('f1');
    expect(elemento.querySelector('prax-toast')?.textContent).toContain(
      'Feriado removido.',
    );
    const desfazer = [
      ...(elemento.querySelector('prax-toast')?.querySelectorAll('button') ??
        []),
    ].find((b) => b.textContent?.includes('Desfazer'));
    desfazer?.click();
    await fixture.whenStable();
    expect(criar).toHaveBeenCalledWith({
      dia: '2026-12-25',
      nome: 'Natal',
    });
  });

  it('erro com Tentar de novo quando a leitura falha; a tentativa recarrega', async () => {
    listar
      .mockRejectedValueOnce({ status: 500, mensagem: 'x' })
      .mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { fixture, elemento, botao } = await montar();
    expect(elemento.textContent).toContain(
      'Não deu para carregar os feriados. Tente de novo.',
    );
    botao('Tentar de novo')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(elemento.querySelector('.feriado')?.textContent).toContain('Natal');
  });
});

function montarAbaAtiva(elemento: HTMLElement): string {
  return (
    elemento
      .querySelector('[role="tab"][aria-selected="true"]')
      ?.getAttribute('aria-label') ?? ''
  ).trim();
}
