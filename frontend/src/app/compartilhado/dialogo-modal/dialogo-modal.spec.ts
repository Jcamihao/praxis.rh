import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DialogoModal } from './dialogo-modal';

@Component({
  imports: [DialogoModal],
  template:
    '<prax-dialogo-modal titulo="Teste"><input id="a" /><button id="z" type="button">Fim</button></prax-dialogo-modal>',
})
class Hospedeiro {}

function tecla(alvo: HTMLElement, shift: boolean): KeyboardEvent {
  const evento = new KeyboardEvent('keydown', {
    key: 'Tab',
    shiftKey: shift,
    bubbles: true,
    cancelable: true,
  });
  alvo.dispatchEvent(evento);
  return evento;
}

describe('DialogoModal: foco preso', () => {
  function montar() {
    const fixture = TestBed.createComponent(Hospedeiro);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('Tab no último elemento volta ao primeiro (botão Fechar)', () => {
    const el = montar();
    const ultimo = el.querySelector('#z') as HTMLElement;
    ultimo.focus();
    const evento = tecla(ultimo, false);
    expect(evento.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(el.querySelector('.fechar'));
    el.remove();
  });

  it('Shift+Tab no primeiro vai ao último', () => {
    const el = montar();
    const primeiro = el.querySelector('.fechar') as HTMLElement;
    primeiro.focus();
    const evento = tecla(primeiro, true);
    expect(evento.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(el.querySelector('#z'));
    el.remove();
  });

  it('Tab no meio segue o caminho normal', () => {
    const el = montar();
    const meio = el.querySelector('#a') as HTMLElement;
    meio.focus();
    expect(tecla(meio, false).defaultPrevented).toBe(false);
    el.remove();
  });
});
