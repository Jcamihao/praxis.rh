import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { EstadoTelaDp } from './estado-tela-dp';

@Component({
  imports: [EstadoTelaDp],
  template:
    '<prax-estado-tela-dp [carregando]="carregando" [erro]="erro" (tentar)="tentar()"><p id="conteudo">pronto</p></prax-estado-tela-dp>',
})
class Hospedeiro {
  carregando = false;
  erro: string | null = null;
  tentar = vi.fn();
}

function montar(ajuste: Partial<Hospedeiro>) {
  const fixture = TestBed.createComponent(Hospedeiro);
  Object.assign(fixture.componentInstance, ajuste);
  fixture.detectChanges();
  return fixture;
}

describe('EstadoTelaDp', () => {
  it('mostra o conteúdo quando não carrega nem falha', () => {
    const el = montar({}).nativeElement as HTMLElement;
    expect(el.querySelector('#conteudo')).not.toBeNull();
  });

  it('carregando mostra o esqueleto e esconde o conteúdo', () => {
    const el = montar({ carregando: true }).nativeElement as HTMLElement;
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(el.querySelector('#conteudo')).toBeNull();
  });

  it('erro mostra o aviso e "Tentar de novo" avisa quem usa', () => {
    const fixture = montar({ erro: 'Não foi possível carregar.' });
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Não foi possível carregar.',
    );
    el.querySelector('button')?.click();
    expect(fixture.componentInstance.tentar).toHaveBeenCalledOnce();
    expect(el.querySelector('#conteudo')).toBeNull();
  });
});
