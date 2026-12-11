import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  digitar,
  enviarFormulario,
  sairDoCampo,
  usarEnviadorFalso,
} from '../../../../nucleo/formularios/teste-formularios';
import { FormularioContratar } from './formulario-contratar';

function montar(): {
  fixture: ComponentFixture<FormularioContratar>;
  raiz: HTMLElement;
  campo: (id: string) => HTMLInputElement;
  erro: (id: string) => string;
} {
  const fixture = TestBed.createComponent(FormularioContratar);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  fixture.detectChanges();
  const raiz = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    raiz,
    campo: (id) => raiz.querySelector<HTMLInputElement>('#' + id)!,
    erro: (id) => raiz.querySelector('#' + id + '-erro')!.textContent,
  };
}

async function esperar(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}

function preencherValido(m: ReturnType<typeof montar>): void {
  digitar(m.campo('razao'), ' Acme Ltda ');
  digitar(m.campo('cnpj'), '11222333000181');
  digitar(m.campo('nome'), 'Maria Silva');
  digitar(m.campo('email'), 'maria@acme.com.br');
  digitar(m.campo('telefone'), '11987654321');
  m.campo('aceite').click();
}

describe('FormularioContratar', () => {
  it('enviar vazio mostra todos os erros e foca o primeiro inválido', () => {
    const falso = usarEnviadorFalso();
    const m = montar();
    enviarFormulario(m.raiz.querySelector('form')!);
    m.fixture.detectChanges();
    expect(m.erro('razao')).toBe('Informe a razão social.');
    expect(m.erro('cnpj')).toBe('Informe o CNPJ.');
    expect(m.erro('nome')).toBe('Informe o nome do responsável.');
    expect(m.erro('email')).toBe('Informe um e-mail.');
    expect(m.erro('telefone')).toBe('Informe um telefone.');
    expect(m.erro('aceite')).toBe('Para continuar, aceite o contato.');
    expect(m.campo('razao').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(m.campo('razao'));
    expect(falso.chamadas).toHaveLength(0);
  });

  it('aplica máscaras ao digitar', () => {
    const m = montar();
    digitar(m.campo('cnpj'), '11222333000181');
    digitar(m.campo('telefone'), '11987654321');
    expect(m.campo('cnpj').value).toBe('11.222.333/0001-81');
    expect(m.campo('telefone').value).toBe('(11) 98765-4321');
  });

  it('revalida ao digitar depois de marcado inválido e limpa o erro', () => {
    const m = montar();
    digitar(m.campo('email'), 'ruim');
    sairDoCampo(m.campo('email'));
    m.fixture.detectChanges();
    expect(m.erro('email')).toBe('E-mail inválido. Confira o endereço.');
    digitar(m.campo('email'), 'maria@acme.com.br');
    m.fixture.detectChanges();
    expect(m.erro('email')).toBe('');
    expect(m.campo('email').hasAttribute('aria-invalid')).toBe(false);
  });

  it('rejeita CNPJ com dígito verificador errado', () => {
    const m = montar();
    digitar(m.campo('cnpj'), '11222333000182');
    sairDoCampo(m.campo('cnpj'));
    m.fixture.detectChanges();
    expect(m.erro('cnpj')).toBe('CNPJ inválido. Confira os números.');
  });

  it('desabilita o botão enquanto envia e mostra o sucesso', async () => {
    const falso = usarEnviadorFalso();
    const m = montar();
    preencherValido(m);
    const botao = m.raiz.querySelector<HTMLButtonElement>(
      'button[type=submit]',
    )!;
    enviarFormulario(m.raiz.querySelector('form')!);
    m.fixture.detectChanges();
    expect(botao.disabled).toBe(true);
    expect(botao.getAttribute('aria-busy')).toBe('true');
    expect(botao.textContent.trim()).toBe('Enviando…');
    expect(falso.chamadas[0].corpo).toEqual({
      razao_social: 'Acme Ltda',
      cnpj: '11.222.333/0001-81',
      nome_responsavel: 'Maria Silva',
      email: 'maria@acme.com.br',
      telefone: '(11) 98765-4321',
      pacote: 'Essencial',
      aceite: 'sim',
      formulario: 'contratar',
      pagina: '/',
    });
    falso.resolver('enviado');
    await esperar(m.fixture);
    const sucesso = m.raiz.querySelector<HTMLElement>('.success')!;
    expect(sucesso.hidden).toBe(false);
    expect(m.raiz.querySelector('form')!.hidden).toBe(true);
    expect(document.activeElement).toBe(sucesso);
    expect(botao.disabled).toBe(false);
    expect(botao.textContent.trim()).toBe('Enviar dados');
  });

  it('em falha mostra o alerta e mantém o formulário', async () => {
    const falso = usarEnviadorFalso();
    const m = montar();
    preencherValido(m);
    enviarFormulario(m.raiz.querySelector('form')!);
    falso.resolver('falhou');
    await esperar(m.fixture);
    const alerta = m.raiz.querySelector<HTMLElement>('[role=alert]')!;
    expect(alerta.hidden).toBe(false);
    expect(alerta.textContent).toContain('Não foi possível enviar agora.');
    expect(m.raiz.querySelector('form')!.hidden).toBe(false);
    expect(m.campo('razao').value).toBe(' Acme Ltda ');
  });

  it('não envia quando a armadilha está preenchida', () => {
    const falso = usarEnviadorFalso();
    const m = montar();
    preencherValido(m);
    m.raiz.querySelector<HTMLInputElement>('[name=_gotcha]')!.value = 'robo';
    enviarFormulario(m.raiz.querySelector('form')!);
    expect(falso.chamadas).toHaveLength(0);
  });
});
