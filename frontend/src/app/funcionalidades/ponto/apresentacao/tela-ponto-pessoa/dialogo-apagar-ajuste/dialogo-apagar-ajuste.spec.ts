import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { DialogoApagarAjuste } from './dialogo-apagar-ajuste';

describe('DialogoApagarAjuste', () => {
  it('mostra o resumo e só confirma no botão Apagar ajuste', () => {
    const fixture = TestBed.createComponent(DialogoApagarAjuste);
    fixture.componentRef.setInput('resumo', '+2h em 14/11: Plantão.');
    const confirmou = vi.fn();
    const fechou = vi.fn();
    fixture.componentInstance.confirmar.subscribe(confirmou);
    fixture.componentInstance.fechar.subscribe(fechou);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('+2h em 14/11: Plantão.');
    expect(el.textContent).toContain('Ajuste não se edita.');
    const botao = (nome: string) =>
      [...el.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === nome,
      );
    botao('Voltar')?.click();
    expect(fechou).toHaveBeenCalledOnce();
    expect(confirmou).not.toHaveBeenCalled();
    botao('Apagar ajuste')?.click();
    expect(confirmou).toHaveBeenCalledOnce();
  });
});
