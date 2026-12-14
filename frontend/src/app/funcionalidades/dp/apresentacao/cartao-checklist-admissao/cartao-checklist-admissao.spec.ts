import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  ListarChecklistsUseCase,
  MarcarPassoChecklistUseCase,
} from '../../aplicacao/checklists.use-cases';
import { RepositorioChecklists } from '../../aplicacao/repositorio-checklists';
import { FluxoChecklists } from '../fluxo-checklists';
import { CartaoChecklistAdmissao } from './cartao-checklist-admissao';

const passo = (
  codigo: string,
  papel: 'ADMIN' | 'ANALISTA',
  feitoEm: string | null,
) => ({
  codigo,
  titulo: codigo,
  alvoEm: '2099-01-01',
  papel,
  feitoEm,
  feitoPorId: null,
  vencido: false,
});

const lista = {
  itens: [
    {
      id: 'c9',
      evento: 'ADMISSAO',
      eventoId: 'outra',
      empresaClienteId: 'e1',
      passos: [passo('BENEFICIOS', 'ANALISTA', null)],
    },
    {
      id: 'c1',
      evento: 'ADMISSAO',
      eventoId: 'a1',
      empresaClienteId: 'e1',
      passos: [
        passo('ASO_ADMISSIONAL', 'ANALISTA', '2026-12-10T10:00:00.000Z'),
        passo('CONTRATO_ASSINADO', 'ADMIN', null),
      ],
    },
  ],
  ilegiveis: 0,
};

describe('CartaoChecklistAdmissao', () => {
  const listar = vi.fn();
  const marcar = vi.fn();

  async function montar(admissaoId = 'a1', admin = false) {
    TestBed.configureTestingModule({
      providers: [{ provide: SessaoStore, useValue: { ehAdmin: () => admin } }],
    });
    TestBed.overrideComponent(CartaoChecklistAdmissao, {
      set: {
        providers: [
          { provide: RepositorioChecklists, useValue: {} },
          { provide: ListarChecklistsUseCase, useValue: { executar: listar } },
          {
            provide: MarcarPassoChecklistUseCase,
            useValue: { executar: marcar },
          },
          FluxoChecklists,
        ],
      },
    });
    const fixture = TestBed.createComponent(CartaoChecklistAdmissao);
    fixture.componentRef.setInput('admissaoId', admissaoId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => {
    listar.mockReset();
    marcar.mockReset();
    listar.mockResolvedValue(lista);
  });

  it('mostra só o checklist desta admissão, com a nota de prazos', async () => {
    const { el } = await montar();
    expect(el.textContent).toContain('1 de 2 passos');
    expect(el.textContent).toContain('Contrato assinado');
    expect(el.textContent).not.toContain('Benefícios');
    expect(el.textContent).toContain(
      'Prazos em dias úteis, contando feriados nacionais e os dias não úteis da conta.',
    );
  });

  it('sem checklist para a admissão mostra o texto do design', async () => {
    const { el } = await montar('nenhuma');
    expect(el.textContent).toContain(
      'O checklist aparece quando a admissão é concluída.',
    );
  });

  it('falha ao carregar mostra o erro com "Tentar de novo"', async () => {
    listar.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const { el } = await montar();
    expect(el.textContent).toContain('Tentar de novo');
  });

  it('administrador marca o passo e o recibo entra sem recarregar', async () => {
    marcar.mockResolvedValue(
      passo('CONTRATO_ASSINADO', 'ADMIN', '2026-12-14T10:00:00.000Z'),
    );
    const { fixture, el } = await montar('a1', true);
    const botao = Array.from(el.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.startsWith('Marcar como feito'),
    ) as HTMLButtonElement;
    botao.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(marcar).toHaveBeenCalledWith('c1', 'CONTRATO_ASSINADO', true);
    expect(el.textContent).toContain('2 de 2 passos');
    expect(el.textContent).toContain('Passo marcado como feito.');
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('analista vê o motivo no passo de administrador', async () => {
    const { el } = await montar('a1', false);
    expect(el.textContent).toContain('Só administradores marcam este passo.');
  });
});
