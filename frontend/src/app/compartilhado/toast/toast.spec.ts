import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Toast } from './toast';

describe('Toast', () => {
  it('mostra o texto como status e só oferece Desfazer quando pedido', () => {
    const fixture = TestBed.createComponent(Toast);
    fixture.componentRef.setInput('texto', 'Lembrete concluído.');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'Lembrete concluído.',
    );
    expect(el.querySelector('button')).toBeNull();

    const desfazer = vi.fn();
    fixture.componentInstance.desfazer.subscribe(desfazer);
    fixture.componentRef.setInput('comDesfazer', true);
    fixture.detectChanges();
    el.querySelector('button')?.click();
    expect(desfazer).toHaveBeenCalledTimes(1);
  });
});
