import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SeletorDias } from './seletor-dias';

describe('SeletorDias', () => {
  it('mostra sete pílulas e devolve o conjunto novo ao alternar uma', () => {
    const fixture = TestBed.createComponent(SeletorDias);
    fixture.componentRef.setInput('valor', [
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    fixture.componentRef.setInput('erro', 'Escolha pelo menos um dia útil.');
    const saidas: boolean[][] = [];
    fixture.componentInstance.mudou.subscribe((v) => saidas.push(v));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const botoes = [...el.querySelectorAll('button')];
    expect(botoes.map((b) => b.textContent?.trim())).toEqual([
      'seg',
      'ter',
      'qua',
      'qui',
      'sex',
      'sáb',
      'dom',
    ]);
    expect(botoes[0].getAttribute('aria-pressed')).toBe('true');
    expect(botoes[5].getAttribute('aria-pressed')).toBe('false');
    botoes[5].click();
    expect(saidas[0]).toEqual([true, true, true, true, true, true, false]);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Escolha pelo menos um dia útil.',
    );
  });
});
