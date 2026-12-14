import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { DialogoEnviarCat } from './dialogo-enviar-cat';

function montar(aviso: AvisoModalDp | null = null) {
  const fixture = TestBed.createComponent(DialogoEnviarCat);
  fixture.componentRef.setInput('nome', 'Felipe Souza');
  fixture.componentRef.setInput('dataDoRegistro', '14/12/2026');
  fixture.componentRef.setInput('aviso', aviso);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const confirmados: unknown[] = [];
  fixture.componentInstance.confirmar.subscribe(() => confirmados.push(1));
  const botao = Array.from(el.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === 'Marcar como enviada',
  ) as HTMLButtonElement;
  return { fixture, el, botao, confirmados };
}

describe('DialogoEnviarCat', () => {
  it('diz que o praxis.rh não envia e mostra pessoa e data do registro', () => {
    const { el } = montar();
    expect(el.textContent).toContain('O praxis.rh não envia a CAT ao governo.');
    expect(el.textContent).toContain('Felipe Souza');
    expect(el.textContent).toContain('14/12/2026');
  });

  it('confirma ao clicar', () => {
    const { botao, confirmados } = montar();
    botao.click();
    expect(confirmados).toHaveLength(1);
  });

  it('resultado desconhecido trava o botão', () => {
    const { botao } = montar({
      titulo: 'Não deu para confirmar.',
      detalhe: '',
      desconhecido: true,
    });
    expect(botao.disabled).toBe(true);
  });
});
