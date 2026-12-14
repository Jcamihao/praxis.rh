import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { DialogoAssinar } from './dialogo-assinar';

function montar(
  extra: {
    aviso?: AvisoModalDp | null;
    atualizada?: boolean;
    assinando?: boolean;
  } = {},
) {
  const fixture = TestBed.createComponent(DialogoAssinar);
  fixture.componentRef.setInput('tipo', 'ASO');
  fixture.componentRef.setInput('resumo', [
    { rotulo: 'Pessoa', valor: 'Ana Souza' },
    { rotulo: 'Resultado', valor: 'Apto' },
  ]);
  fixture.componentRef.setInput('aviso', extra.aviso ?? null);
  fixture.componentRef.setInput('versaoAtualizada', extra.atualizada ?? false);
  fixture.componentRef.setInput('assinando', extra.assinando ?? false);
  fixture.detectChanges();
  const confirmados: number[] = [];
  fixture.componentInstance.confirmar.subscribe(() => confirmados.push(1));
  const fechamentos: number[] = [];
  fixture.componentInstance.fechar.subscribe(() => fechamentos.push(1));
  return { el: fixture.nativeElement as HTMLElement, confirmados, fechamentos };
}

const botaoAssinar = (el: HTMLElement) =>
  el.querySelector('button.azul') as HTMLButtonElement;

describe('DialogoAssinar', () => {
  it('mostra o resumo, o texto de conferência e confirma', () => {
    const { el, confirmados } = montar();
    expect(el.textContent).toContain('Assinar ASO');
    expect(el.textContent).toContain(
      'Ao assinar, você confirma que conferiu este conteúdo. Se ele mudar depois, a assinatura deixa de valer.',
    );
    expect(el.textContent).toContain('Ana Souza');
    expect(el.querySelectorAll('prax-rotulo-saude')).toHaveLength(1);
    botaoAssinar(el).click();
    expect(confirmados).toHaveLength(1);
  });

  it('depois de conteúdo mudou o botão assina a versão atual', () => {
    const { el } = montar({ atualizada: true });
    expect(botaoAssinar(el).textContent).toContain('Assinar versão atual');
  });

  it('resultado desconhecido bloqueia o botão e mostra o aviso', () => {
    const { el } = montar({
      aviso: {
        titulo:
          'Não deu para confirmar se salvou. Confira a tela antes de tentar de novo.',
        detalhe: '',
        desconhecido: true,
      },
    });
    expect(botaoAssinar(el).disabled).toBe(true);
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'Confira a tela',
    );
  });

  it('enquanto assina o botão fica desabilitado', () => {
    const { el } = montar({ assinando: true });
    expect(botaoAssinar(el).disabled).toBe(true);
  });

  it('enquanto assina, Cancelar, o X e Esc não fecham o modal', () => {
    const { el, fechamentos } = montar({ assinando: true });
    const cancelar = el.querySelector('button.contorno') as HTMLButtonElement;
    expect(cancelar.disabled).toBe(true);
    cancelar.click();
    el.querySelector<HTMLButtonElement>('button.fechar')?.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fechamentos).toHaveLength(0);
  });
});
