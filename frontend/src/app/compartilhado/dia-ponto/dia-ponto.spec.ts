import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { DiaPonto, type TipoDiaPonto } from './dia-ponto';

@Component({
  imports: [DiaPonto],
  template: `<prax-dia-ponto
    dia="11"
    semana="qua"
    [batidas]="batidas"
    [horas]="horas"
    [tipo]="tipo"
    [rotulo]="rotulo"
    (ajustar)="ajustou()"
  />`,
})
class Anfitriao {
  batidas: string[] | null = null;
  horas = '—';
  tipo: TipoDiaPonto = 'pendente';
  rotulo = 'Sem registro';
  ajustou = vi.fn();
}

function montar(ajustes: Partial<Anfitriao> = {}) {
  const fixture = TestBed.createComponent(Anfitriao);
  Object.assign(fixture.componentInstance, ajustes);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('DiaPonto', () => {
  it('mostra dia, semana, traços e o botão Ajustar na pendência', () => {
    const { el, fixture } = montar();
    expect(el.querySelector('.dia')?.textContent).toContain('11');
    expect(el.querySelector('.dia')?.textContent).toContain('qua');
    expect(
      [...el.querySelectorAll('.batida')].map((e) => e.textContent),
    ).toEqual(['—', '—', '—', '—']);
    expect(el.querySelector('.etiqueta')?.textContent).toContain(
      'Sem registro',
    );
    el.querySelector<HTMLButtonElement>('button.ajustar')?.click();
    expect(fixture.componentInstance.ajustou).toHaveBeenCalledOnce();
  });

  it('mostra as quatro batidas e as horas, sem botão, num dia normal', () => {
    const { el } = montar({
      batidas: ['08:58', '12:04', '13:05', '18:09'],
      horas: '8h 10min',
      tipo: 'ok',
      rotulo: '',
    });
    expect(
      [...el.querySelectorAll('.batida')].map((e) => e.textContent),
    ).toEqual(['08:58', '12:04', '13:05', '18:09']);
    expect(el.querySelector('.horas')?.textContent).toContain('8h 10min');
    expect(el.querySelector('button')).toBeNull();
    expect(el.querySelector('.etiqueta')).toBeNull();
  });
});
