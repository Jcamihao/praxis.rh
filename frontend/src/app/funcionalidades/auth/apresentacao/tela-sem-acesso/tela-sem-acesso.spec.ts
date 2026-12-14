import { provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TelaSemAcesso } from './tela-sem-acesso';

@Component({ template: '' })
class DestinoFalso {}

describe('TelaSemAcesso', () => {
  it('mostra o bloqueio e o caminho de volta ao início', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '', component: DestinoFalso }])],
    });
    const fixture = TestBed.createComponent(TelaSemAcesso);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.querySelector('h1')?.textContent?.trim()).toBe(
      'Este módulo não está no seu plano.',
    );
    expect(tela.textContent).toContain(
      'Fale com o administrador da sua empresa.',
    );
    const voltar = tela.querySelector<HTMLAnchorElement>('a.inicio')!;
    expect(voltar.textContent?.trim()).toBe('Voltar ao Início');
    expect(voltar.getAttribute('href')).toBe('/inicio');
    expect(tela.querySelector('[aria-hidden="true"] svg')).not.toBeNull();
  });
});
