import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DialogoAnexarAso } from './dialogo-anexar-aso';

function montar() {
  const fixture = TestBed.createComponent(DialogoAnexarAso);
  fixture.detectChanges();
  const emitidos: string[] = [];
  fixture.componentInstance.anexar.subscribe((b) => emitidos.push(b));
  return { fixture, el: fixture.nativeElement as HTMLElement, emitidos };
}

function escolher(el: HTMLElement, arquivo: File): void {
  const campo = el.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(campo, 'files', {
    value: { item: () => arquivo, length: 1 },
    configurable: true,
  });
  campo.dispatchEvent(new Event('change'));
}

const salvar = (el: HTMLElement) =>
  el.querySelector('button[type="submit"]') as HTMLButtonElement;
const erro = (el: HTMLElement) => el.querySelector('#anexo-arquivo-erro');

describe('DialogoAnexarAso', () => {
  it('sem arquivo, salvar pede para escolher um', () => {
    const { fixture, el, emitidos } = montar();
    salvar(el).click();
    fixture.detectChanges();
    expect(erro(el)?.textContent).toContain('Escolha um arquivo.');
    expect(emitidos).toEqual([]);
  });

  it('arquivo vazio, grande e de outro tipo são barrados antes de enviar', () => {
    const { fixture, el, emitidos } = montar();
    escolher(el, new File([], 'aso.pdf', { type: 'application/pdf' }));
    fixture.detectChanges();
    expect(erro(el)?.textContent).toContain('Arquivo vazio.');
    expect(salvar(el).disabled).toBe(true);

    const grande = new File(['x'], 'scan.pdf', { type: 'application/pdf' });
    Object.defineProperty(grande, 'size', { value: 5 * 1024 * 1024 + 1 });
    escolher(el, grande);
    fixture.detectChanges();
    expect(erro(el)?.textContent).toContain('Arquivo acima de 5 MB.');

    escolher(el, new File(['x'], 'aso.docx', { type: 'application/msword' }));
    fixture.detectChanges();
    expect(erro(el)?.textContent).toContain('Tipo de arquivo não aceito.');
    expect(emitidos).toEqual([]);
  });

  it('arquivo bom: entrega só o base64, sem o prefixo data:', async () => {
    const { fixture, el, emitidos } = montar();
    escolher(
      el,
      new File([new Uint8Array([37, 80, 68, 70])], 'aso.pdf', {
        type: 'application/pdf',
      }),
    );
    fixture.detectChanges();
    expect(salvar(el).disabled).toBe(false);
    salvar(el).click();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 20));
    expect(emitidos).toEqual(['JVBERg==']);
  });
});
