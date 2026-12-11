import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  digitar,
  enviarFormulario,
  sairDoCampo,
  usarEnviadorFalso,
} from '../../../../nucleo/formularios/teste-formularios';
import { EmBreve } from './em-breve';

function montar(): {
  fixture: ComponentFixture<EmBreve>;
  raiz: HTMLElement;
  email: HTMLInputElement;
} {
  const fixture = TestBed.createComponent(EmBreve);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  fixture.detectChanges();
  const raiz = fixture.nativeElement as HTMLElement;
  return { fixture, raiz, email: raiz.querySelector('#aviso-email')! };
}

const erro = (raiz: HTMLElement): string =>
  raiz.querySelector('#aviso-email-erro')!.textContent;

describe('EmBreve', () => {
  it('renderiza os textos principais', () => {
    const { raiz } = montar();
    expect(raiz.textContent).toContain('Quero ser avisado');
    expect(raiz.querySelector('form#form-aviso')).not.toBeNull();
    expect(raiz.querySelectorAll('.chips li').length).toBe(2);
    expect(raiz.querySelectorAll('[hidden]').length).toBe(2);
    expect(raiz.querySelector('#aviso-email-erro')!.matches(':empty')).toBe(
      true,
    );
  });

  it('campo vazio mostra erro e foca o e-mail', () => {
    const falso = usarEnviadorFalso();
    const { fixture, raiz, email } = montar();
    enviarFormulario(raiz.querySelector('form')!);
    fixture.detectChanges();
    expect(erro(raiz)).toBe('Informe um e-mail.');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(email);
    expect(falso.chamadas).toHaveLength(0);
  });

  it('e-mail inválido ao sair do campo', () => {
    const { fixture, raiz, email } = montar();
    digitar(email, 'nada');
    sairDoCampo(email);
    fixture.detectChanges();
    expect(erro(raiz)).toBe('E-mail inválido. Confira o endereço.');
  });

  it('desabilita o botão ao enviar e mostra o sucesso', async () => {
    const falso = usarEnviadorFalso();
    const { fixture, raiz, email } = montar();
    digitar(email, ' maria@acme.com.br ');
    const botao = raiz.querySelector<HTMLButtonElement>('button')!;
    enviarFormulario(raiz.querySelector('form')!);
    fixture.detectChanges();
    expect(botao.disabled).toBe(true);
    expect(botao.getAttribute('aria-busy')).toBe('true');
    expect(botao.textContent.trim()).toBe('Enviando…');
    expect(falso.chamadas[0].corpo).toEqual({
      email: 'maria@acme.com.br',
      formulario: 'aviso',
      pagina: '/',
    });
    falso.resolver('simulado');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(raiz.querySelector<HTMLElement>('[data-ok]')!.hidden).toBe(false);
    expect(botao.disabled).toBe(false);
    expect(botao.textContent.trim()).toBe('Quero ser avisado');
    expect(email.value).toBe('');
  });

  it('em falha mostra o alerta role=alert', async () => {
    const falso = usarEnviadorFalso();
    const { fixture, raiz, email } = montar();
    digitar(email, 'maria@acme.com.br');
    enviarFormulario(raiz.querySelector('form')!);
    falso.resolver('falhou');
    await fixture.whenStable();
    fixture.detectChanges();
    const alerta = raiz.querySelector<HTMLElement>('[role=alert]')!;
    expect(alerta.hidden).toBe(false);
    expect(alerta.textContent).toContain('Tente de novo em alguns minutos.');
    expect(raiz.querySelector<HTMLElement>('[data-ok]')!.hidden).toBe(true);
  });
});
