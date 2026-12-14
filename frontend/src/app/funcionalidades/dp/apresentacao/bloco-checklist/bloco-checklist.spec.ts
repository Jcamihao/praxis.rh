import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  chaveDoPasso,
  type ChecklistDto,
  type PassoChecklistDto,
} from '../../dominio/checklist';
import { BlocoChecklist, type MarcacaoPasso } from './bloco-checklist';

const passo = (
  codigo: string,
  extra: Partial<PassoChecklistDto> = {},
): PassoChecklistDto => ({
  codigo,
  titulo: codigo,
  alvoEm: '2026-12-20',
  papel: 'ANALISTA',
  feitoEm: null,
  feitoPorId: null,
  vencido: false,
  ...extra,
});

const CHECKLIST: ChecklistDto = {
  id: 'c1',
  evento: 'ADMISSAO',
  eventoId: 'a1',
  empresaClienteId: 'e1',
  passos: [
    passo('ASO_ADMISSIONAL', { feitoEm: '2026-12-10T10:00:00.000Z' }),
    passo('CONTRATO_ASSINADO', { papel: 'ADMIN' }),
    passo('BENEFICIOS', { alvoEm: '2026-12-08' }),
  ],
};

function montar(opcoes: { ehAdmin?: boolean; ocupado?: string | null } = {}) {
  const fixture = TestBed.createComponent(BlocoChecklist);
  fixture.componentRef.setInput('checklist', CHECKLIST);
  fixture.componentRef.setInput('ehAdmin', opcoes.ehAdmin ?? false);
  fixture.componentRef.setInput('ocupado', opcoes.ocupado ?? null);
  fixture.componentRef.setInput('hoje', '2026-12-14');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const pedidos: MarcacaoPasso[] = [];
  fixture.componentInstance.marcar.subscribe((p) => pedidos.push(p));
  const botoes = () => Array.from(el.querySelectorAll('button'));
  return { el, pedidos, botoes };
}

describe('BlocoChecklist', () => {
  it('mostra progresso, atrasados, responsável, prazo e o estado escrito', () => {
    const { el } = montar();
    const texto = el.textContent ?? '';
    expect(texto).toContain('1 de 3 passos');
    expect(texto).toContain('1 passo atrasado');
    expect(texto).toContain('Analista · até 20/12/2026');
    expect(texto).toContain('Administrador · até 20/12/2026');
    for (const estado of ['Feito', 'Pendente', 'Atrasado']) {
      expect(texto).toContain(estado);
    }
    expect(
      el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow'),
    ).toBe('33');
  });

  it('analista: passo de administrador não tem botão e mostra o motivo em texto', () => {
    const { el, botoes } = montar({ ehAdmin: false });
    expect(botoes().map((b) => b.getAttribute('aria-label'))).toEqual([
      'Desfazer: ASO admissional',
      'Marcar como feito: Benefícios',
    ]);
    expect(el.querySelector('.motivo')?.textContent).toContain(
      'Só administradores marcam este passo.',
    );
  });

  it('administrador: marca todos e não mostra motivo', () => {
    const { el, botoes } = montar({ ehAdmin: true });
    expect(botoes()).toHaveLength(3);
    expect(el.querySelector('.motivo')).toBeNull();
  });

  it('o clique pede marcar ou desfazer com o checklist e o código', () => {
    const { botoes, pedidos } = montar({ ehAdmin: true });
    botoes()[0]?.click();
    botoes()[1]?.click();
    expect(pedidos).toEqual([
      { checklistId: 'c1', codigo: 'ASO_ADMISSIONAL', feito: false },
      { checklistId: 'c1', codigo: 'CONTRATO_ASSINADO', feito: true },
    ]);
  });

  it('enquanto um passo grava, os botões ficam desabilitados', () => {
    const { botoes } = montar({
      ehAdmin: true,
      ocupado: chaveDoPasso('c1', 'BENEFICIOS'),
    });
    expect(botoes().every((b) => b.disabled)).toBe(true);
  });
});
