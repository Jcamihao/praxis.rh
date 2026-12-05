import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { mascararCpf } from '../../dominio/formulario-pessoa';
import { CampoFormulario } from './campo-formulario';

function montar(entradas: Record<string, unknown>) {
  const fixture = TestBed.createComponent(CampoFormulario);
  fixture.componentRef.setInput('idCampo', 'campo-x');
  fixture.componentRef.setInput('rotulo', 'CPF');
  for (const [nome, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nome, valor);
  }
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('CampoFormulario', () => {
  it('liga o rótulo à caixa e mostra "(opcional)" e o contador', () => {
    const { el } = montar({ opcional: true, contador: '3/60' });
    const rotulo = el.querySelector('label') as HTMLLabelElement;
    expect(rotulo.htmlFor).toBe('campo-x');
    expect(rotulo.textContent).toContain('(opcional)');
    expect(el.querySelector('.contador')?.textContent).toBe('3/60');
  });

  it('erro aparece com alerta, borda marcada e liga a caixa ao texto', () => {
    const { el } = montar({ erro: 'CPF inválido. Confira os números.' });
    const caixa = el.querySelector('input') as HTMLInputElement;
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'CPF inválido.',
    );
    expect(caixa.classList.contains('com-erro')).toBe(true);
    expect(caixa.getAttribute('aria-invalid')).toBe('true');
    expect(caixa.getAttribute('aria-describedby')).toBe('campo-x-erro');
  });

  it('com máscara, o que o usuário digita volta mascarado e é emitido assim', () => {
    const { fixture, el } = montar({ mascara: mascararCpf });
    const recebidos: string[] = [];
    fixture.componentInstance.alterou.subscribe((v) => recebidos.push(v));
    const caixa = el.querySelector('input') as HTMLInputElement;
    caixa.value = '39053a344705';
    caixa.dispatchEvent(new Event('input'));
    expect(caixa.value).toBe('390.533.447-05');
    expect(recebidos).toEqual(['390.533.447-05']);
  });

  it('select marca a opção do valor e emite a escolha', () => {
    const { fixture, el } = montar({
      tipo: 'select',
      valor: 'b',
      placeholder: 'Escolha',
      opcoes: [
        { valor: 'a', rotulo: 'A' },
        { valor: 'b', rotulo: 'B' },
      ],
    });
    const recebidos: string[] = [];
    fixture.componentInstance.alterou.subscribe((v) => recebidos.push(v));
    const caixa = el.querySelector('select') as HTMLSelectElement;
    expect(caixa.value).toBe('b');
    caixa.value = 'a';
    caixa.dispatchEvent(new Event('change'));
    expect(recebidos).toEqual(['a']);
  });
});
