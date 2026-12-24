import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hojeSaoPaulo } from '../../../ausencias/dominio/ausencias';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  CriarFeriasColetivasUseCase,
  ListarFeriasColetivasUseCase,
} from '../../aplicacao/ferias-coletivas.use-cases';
import type { FeriasColetivaDto } from '../../dominio/ferias-coletivas';
import { TelaFeriasColetivas } from './tela-ferias-coletivas';

const anoAtual = hojeSaoPaulo(new Date()).slice(0, 4);

const campanha = (
  campos: Partial<FeriasColetivaDto> = {},
): FeriasColetivaDto => ({
  id: 'c1',
  empresaClienteId: 'e1',
  inicio: '2027-01-04',
  fim: '2027-01-15',
  situacao: 'PLANEJADA',
  avisoMinisterioEm: null,
  avisoSindicatoEm: '2026-12-10',
  avisoLocalEm: null,
  criadoEm: '2026-12-01T10:00:00Z',
  aplicadoEm: null,
  canceladoEm: null,
  ...campos,
});

describe('TelaFeriasColetivas', () => {
  const listarEmpresas = vi.fn<() => Promise<unknown[]>>();
  const listar =
    vi.fn<
      (empresaClienteId: string, ano: string) => Promise<FeriasColetivaDto[]>
    >();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaFeriasColetivas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (nome: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) =>
          b.getAttribute('aria-label') === nome ||
          (b.textContent ?? '').trim() === nome,
      );
    return { fixture, elemento, botao };
  };

  beforeEach(() => {
    listarEmpresas.mockReset();
    listar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: { executar: listarEmpresas },
        },
        {
          provide: ListarFeriasColetivasUseCase,
          useValue: { executar: listar },
        },
        {
          provide: CriarFeriasColetivasUseCase,
          useValue: { executar: vi.fn() },
        },
      ],
    });
    listarEmpresas.mockResolvedValue([
      { id: 'e1', nome: 'Acme' },
      { id: 'e2', nome: 'Beta' },
    ]);
    listar.mockResolvedValue([]);
  });

  it('carrega a primeira empresa com o ano atual', async () => {
    await montar();
    expect(listar).toHaveBeenCalledWith('e1', anoAtual);
  });

  it('mostra período, situação, marcadores de aviso e data de criação', async () => {
    listar.mockResolvedValue([campanha()]);
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('04/01 – 15/01');
    expect(elemento.textContent).toContain('Planejada');
    expect(elemento.textContent).toContain('Criada em 01/12/2026');
    const feitos = [...elemento.querySelectorAll('.marca.feito')];
    expect(feitos.map((m) => m.getAttribute('aria-label'))).toEqual([
      'Aviso ao Sindicato: registrado em 10/12/2026',
    ]);
    expect(
      elemento.querySelector(
        '.marca:not(.feito)[aria-label="Aviso ao Ministério do Trabalho: pendente"]',
      ),
    ).not.toBeNull();
  });

  it('vazio explicativo quando o ano não tem campanha', async () => {
    const { elemento } = await montar();
    expect(elemento.textContent).toContain(
      `Nenhum período coletivo em ${anoAtual}.`,
    );
  });

  it('trocar de empresa recarrega com a empresa escolhida', async () => {
    const { fixture, elemento } = await montar();
    const seletor = elemento.querySelector<HTMLSelectElement>('select');
    if (!seletor) throw new Error('sem seletor de empresa');
    seletor.value = 'e2';
    seletor.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(listar).toHaveBeenLastCalledWith('e2', anoAtual);
  });

  it('trocar de ano recarrega com o ano digitado; ano inválido é ignorado', async () => {
    const { fixture, elemento } = await montar();
    const campo = elemento.querySelector<HTMLInputElement>('input');
    if (!campo) throw new Error('sem campo de ano');
    campo.value = '2025';
    campo.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(listar).toHaveBeenLastCalledWith('e1', '2025');
    campo.value = 'xx';
    campo.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(listar).toHaveBeenLastCalledWith('e1', '2025');
  });

  it('erro ao listar mostra o aviso e o tentar de novo recarrega', async () => {
    listar.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { botao, fixture } = await montar();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Não deu para carregar as férias coletivas. Tente de novo.',
    );
    listar.mockResolvedValue([campanha()]);
    botao('Tentar de novo')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(listar).toHaveBeenCalledTimes(2);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Planejada',
    );
  });

  it('linha abre o detalhe da campanha', async () => {
    listar.mockResolvedValue([campanha()]);
    const { botao } = await montar();
    expect(botao('Abrir período de 04/01 – 15/01')).toBeDefined();
  });
});
