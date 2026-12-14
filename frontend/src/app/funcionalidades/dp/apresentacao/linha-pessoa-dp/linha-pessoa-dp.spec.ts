import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LinhaPessoaDp } from './linha-pessoa-dp';

describe('LinhaPessoaDp', () => {
  it('mostra avatar, nome, cargo e colunas', () => {
    const fixture = TestBed.createComponent(LinhaPessoaDp);
    fixture.componentRef.setInput('nome', 'Ana Souza');
    fixture.componentRef.setInput('subtitulo', 'Analista');
    fixture.componentRef.setInput('colunas', [
      { rotulo: 'Início', valor: '01/12/2026', detalhe: 'x' },
    ]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('prax-avatar')).not.toBeNull();
    expect(el.querySelector('.nome')?.textContent).toBe('Ana Souza');
    expect(el.querySelector('.subtitulo')?.textContent).toBe('Analista');
    expect(el.querySelector('.coluna .valor')?.textContent).toBe('01/12/2026');
  });

  it('esconde o avatar nas linhas que não são de pessoa', () => {
    const fixture = TestBed.createComponent(LinhaPessoaDp);
    fixture.componentRef.setInput('nome', 'CAT de trabalho');
    fixture.componentRef.setInput('comAvatar', false);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('prax-avatar'),
    ).toBeNull();
  });
});
