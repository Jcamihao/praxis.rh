import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CampoDataDp } from './campo-data-dp';

function montar(erro?: string) {
  const fixture = TestBed.createComponent(CampoDataDp);
  fixture.componentRef.setInput('idCampo', 'inicio');
  fixture.componentRef.setInput('rotulo', 'Início');
  fixture.componentRef.setInput('erro', erro);
  fixture.detectChanges();
  return fixture;
}

describe('CampoDataDp', () => {
  it('aplica a máscara dd/mm/aaaa enquanto digita e atualiza o valor', () => {
    const fixture = montar();
    const campo = (fixture.nativeElement as HTMLElement).querySelector(
      'input',
    ) as HTMLInputElement;
    campo.value = '01122026';
    campo.dispatchEvent(new Event('input'));
    expect(campo.value).toBe('01/12/2026');
    expect(fixture.componentInstance.valor()).toBe('01/12/2026');
  });

  it('liga o erro ao campo por aria-describedby e aria-invalid', () => {
    const fixture = montar('Data inválida. Use dd/mm/aaaa.');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const campo = el.querySelector('input') as HTMLInputElement;
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    expect(campo.getAttribute('aria-describedby')).toBe('inicio-erro');
    expect(el.querySelector('#inicio-erro')?.textContent).toContain(
      'Data inválida',
    );
  });

  it('sem erro, o campo não aponta para aviso', () => {
    const campo = (montar().nativeElement as HTMLElement).querySelector(
      'input',
    );
    expect(campo?.getAttribute('aria-describedby')).toBeNull();
    expect(campo?.getAttribute('aria-invalid')).toBeNull();
  });
});
