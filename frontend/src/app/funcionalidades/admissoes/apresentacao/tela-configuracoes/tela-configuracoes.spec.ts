import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TelaConfiguracoes } from './tela-configuracoes';

const regra = {
  ativo: false,
  canal: 'EMAIL',
  dias: [7, 3, 1],
  repetirACadaDias: 2,
  hora: '09:00',
};
function iniciar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(TelaConfiguracoes);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}
describe('Configurações de lembretes', () => {
  it('carrega e salva regras, sem prometer envio automático', async () => {
    const { fixture, http } = iniciar();
    http.expectOne('/configuracao-lembretes').flush(regra);
    await fixture.whenStable();
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.textContent).toContain('Lembretes desligados');
    expect(
      tela.querySelector('[role=switch]')?.getAttribute('aria-checked'),
    ).toBe('false');
    (tela.querySelector('[role=switch]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(tela.textContent).toContain('Lembretes ligados');
    const teste = [...tela.querySelectorAll('button')].find((botao) =>
      botao.textContent?.includes('Enviar um teste'),
    );
    expect(teste?.disabled).toBe(true);
    [...tela.querySelectorAll('button')]
      .find((botao) => botao.textContent?.trim() === 'Salvar')
      ?.click();
    const req = http.expectOne('/configuracao-lembretes');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ ...regra, ativo: true });
    req.flush({ ...regra, ativo: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(tela.textContent).toContain('Configurações salvas.');
    http.verify();
  });
  it('marca o cartão do canal escolhido e bloqueia o SMS indisponível', async () => {
    const { fixture, http } = iniciar();
    http.expectOne('/configuracao-lembretes').flush(regra);
    await fixture.whenStable();
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    const cartoes = [
      ...tela.querySelectorAll<HTMLButtonElement>('[role=radio]'),
    ];
    expect(cartoes).toHaveLength(3);
    expect(
      cartoes[0].getAttribute('aria-checked') === 'true' &&
        cartoes
          .slice(1)
          .every((c) => c.getAttribute('aria-checked') !== 'true'),
    ).toBe(true);
    expect(cartoes[2].disabled).toBe(true);
    const whatsapp = cartoes[1];
    whatsapp.click();
    fixture.detectChanges();
    expect(whatsapp.getAttribute('aria-checked')).toBe('true');
    http.verify();
  });
  it('lista os prazos do maior para o menor e aceita remover', async () => {
    const { fixture, http } = iniciar();
    http.expectOne('/configuracao-lembretes').flush(regra);
    await fixture.whenStable();
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    const prazos = [...tela.querySelectorAll('.prazo')].map((p) =>
      p.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(prazos[0]).toContain('7 dias');
    expect(prazos[2]).toContain('1 dia');
    tela
      .querySelector<HTMLButtonElement>('button[aria-label="Remover 3 dias"]')!
      .click();
    fixture.detectChanges();
    expect(tela.querySelectorAll('.prazo')).toHaveLength(2);
    http.verify();
  });
  it('permite tentar novamente quando não consegue carregar', async () => {
    const { fixture, http } = iniciar();
    http
      .expectOne('/configuracao-lembretes')
      .flush({}, { status: 500, statusText: 'Erro' });
    await fixture.whenStable();
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.textContent).toContain(
      'Não foi possível carregar as configurações.',
    );
    expect(tela.querySelector('[role=switch]')).toBeNull();
    [...tela.querySelectorAll('button')]
      .find((botao) => botao.textContent?.trim() === 'Tentar de novo')
      ?.click();
    http.expectOne('/configuracao-lembretes').flush(regra);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(tela.querySelector('[role=switch]')).not.toBeNull();
    http.verify();
  });
  it('carrega o histórico e mostra o estado vazio', async () => {
    const { fixture, http } = iniciar();
    http.expectOne('/configuracao-lembretes').flush(regra);
    await fixture.whenStable();
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    [...tela.querySelectorAll('[role=tab]')]
      .find((aba) => aba.textContent?.includes('Histórico'))
      ?.dispatchEvent(new MouseEvent('click'));
    const req = http.expectOne(
      (r) => r.url === '/lembretes-enviados' && r.params.get('pagina') === '1',
    );
    req.flush({ itens: [], total: 0 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(tela.textContent).toContain('Nenhum lembrete enviado ainda.');
    http.verify();
  });
});
