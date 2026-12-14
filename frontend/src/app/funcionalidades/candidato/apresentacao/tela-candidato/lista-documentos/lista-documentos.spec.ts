import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EnviarDocumentoUseCase } from '../../../aplicacao/enviar-documento.use-case';
import type {
  AdmissaoPublica,
  DocumentoPublico,
} from '../../../dominio/admissao-publica';
import { ListaDocumentos } from './lista-documentos';

const documentos: DocumentoPublico[] = [
  { tipo: 'RG_CNH', obrigatorio: true, situacao: 'FALTA' },
  { tipo: 'CPF', obrigatorio: true, situacao: 'ENVIADO' },
  { tipo: 'COMPROVANTE_RESIDENCIA', obrigatorio: true, situacao: 'ILEGIVEL' },
  { tipo: 'FOTO_3X4', obrigatorio: false, situacao: 'FALTA' },
];

const admissao: AdmissaoPublica = {
  empresaNome: 'Padaria Trigo Bom Ltda.',
  cargo: 'Auxiliar de padeiro',
  diasAteInicio: 7,
  aberta: true,
  perfil: 'PESSOA',
  dados: {
    nome: 'Lucas Ferreira',
    cpf: '52998224725',
    rg: '12.345.678-9',
    nascimento: '1990-05-17',
    endereco: 'Rua Exemplo, 100',
    telefone: '11999990000',
  },
  documentos,
};

const arquivo = (tipo: string, tamanho = 10) =>
  new File([new Uint8Array(tamanho)], 'documento', { type: tipo });

describe('ListaDocumentos', () => {
  const enviar =
    vi.fn<(tipo: string, arquivo: File) => Promise<AdmissaoPublica>>();
  let fixture: ReturnType<typeof criar>;
  let elemento: HTMLElement;

  function criar() {
    return TestBed.createComponent(ListaDocumentos);
  }

  const itemDo = (tipo: string) =>
    elemento.querySelector<HTMLElement>(`li[data-tipo="${tipo}"]`)!;
  const escolher = (tipo: string, arq: File | null) => {
    const campo = elemento.querySelector<HTMLInputElement>(
      `#arquivo-${tipo}-arquivos`,
    )!;
    Object.defineProperty(campo, 'files', {
      value: arq ? [arq] : [],
      configurable: true,
    });
    campo.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  it('ao aparecer, o título do passo recebe o foco', () => {
    expect(document.activeElement?.id).toBe('titulo-documentos');
  });

  it('lista vazia mostra a mensagem para falar com o RH', () => {
    fixture.componentRef.setInput('admissao', { ...admissao, documentos: [] });
    fixture.detectChanges();

    expect(elemento.textContent).toContain(
      'Nenhum documento para enviar. Fale com o RH.',
    );
    expect(elemento.querySelectorAll('li')).toHaveLength(0);
  });

  beforeEach(() => {
    enviar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: EnviarDocumentoUseCase, useValue: { executar: enviar } },
      ],
    });
    fixture = criar();
    fixture.componentRef.setInput('admissao', admissao);
    fixture.detectChanges();
    elemento = fixture.nativeElement as HTMLElement;
  });

  it('mostra rótulo, situação e ação de cada documento', () => {
    expect(itemDo('RG_CNH').textContent).toContain('RG ou CNH');
    expect(itemDo('RG_CNH').textContent).toContain('Falta');
    expect(itemDo('RG_CNH').textContent).toContain('Enviar');
    expect(itemDo('CPF').textContent).toContain('Enviado');
    expect(itemDo('CPF').textContent).toContain('Reenviar');
  });

  it('Enviar abre as três fontes e Fechar as esconde', () => {
    const botao = elemento.querySelector<HTMLButtonElement>(
      'li[data-tipo="RG_CNH"] button.acao',
    )!;
    const fontes = elemento.querySelector<HTMLElement>(
      'li[data-tipo="RG_CNH"] .fontes',
    )!;

    botao.click();
    fixture.detectChanges();
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    expect(botao.textContent).toContain('Fechar');
    expect(fontes.hidden).toBe(false);

    botao.click();
    fixture.detectChanges();
    expect(fontes.hidden).toBe(true);
  });

  it('ilegível mostra o aviso de arquivo mais nítido e o reenvio', () => {
    const item = itemDo('COMPROVANTE_RESIDENCIA');
    expect(item.textContent).toContain('Ilegível');
    expect(item.textContent).toContain(
      'Envie uma foto mais nítida ou um arquivo legível.',
    );
    expect(item.textContent).toContain('Reenviar');
  });

  it('opcional vem marcado como (opcional)', () => {
    expect(itemDo('FOTO_3X4').textContent).toContain('(opcional)');
    expect(itemDo('RG_CNH').textContent).not.toContain('(opcional)');
  });

  it('o campo aceita só PDF, JPEG e PNG', () => {
    expect(
      elemento
        .querySelector('#arquivo-RG_CNH-arquivos')!
        .getAttribute('accept'),
    ).toBe('application/pdf,image/jpeg,image/png');
  });

  it('arquivo vazio, grande demais ou de tipo errado não chama a API', () => {
    escolher('RG_CNH', arquivo('application/pdf', 0));
    expect(itemDo('RG_CNH').textContent).toContain(
      'Arquivo vazio. Escolha outro.',
    );

    escolher('RG_CNH', arquivo('image/png', 5_242_881));
    expect(itemDo('RG_CNH').textContent).toContain(
      'Arquivo maior que 5 MB. Envie um arquivo menor.',
    );

    escolher('RG_CNH', arquivo('application/x-msdownload'));
    expect(itemDo('RG_CNH').textContent).toContain(
      'Formato não aceito. Envie PDF, JPG ou PNG.',
    );

    expect(enviar).not.toHaveBeenCalled();
  });

  it('5.242.880 bytes passa e chama a API com tipo e arquivo', async () => {
    const ok = arquivo('image/png', 5_242_880);
    enviar.mockResolvedValue(admissao);
    const emitida = vi.fn();
    fixture.componentInstance.atualizada.subscribe(emitida);

    escolher('RG_CNH', ok);
    await fixture.whenStable();

    expect(enviar).toHaveBeenCalledWith('RG_CNH', ok);
    expect(emitida).toHaveBeenCalledWith(admissao);
  });

  it('seleção cancelada não faz nada e não mostra erro', () => {
    escolher('RG_CNH', null);
    expect(enviar).not.toHaveBeenCalled();
    expect(elemento.querySelector('[role=alert]')).toBeNull();
  });

  it('um envio por vez: enquanto envia, os outros botões ficam desativados e não chamam a API', () => {
    enviar.mockReturnValue(new Promise(() => undefined));
    escolher('RG_CNH', arquivo('application/pdf'));
    fixture.detectChanges();

    expect(
      elemento.querySelector<HTMLInputElement>('#arquivo-CPF-arquivos')!
        .disabled,
    ).toBe(true);
    escolher('CPF', arquivo('application/pdf'));
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(itemDo('RG_CNH').textContent).toContain('Enviando');
  });

  it('413 do servidor mostra o texto do documento; 404 sai pela saída falhou', async () => {
    enviar.mockRejectedValueOnce({ status: 413, mensagem: 'grande' });
    escolher('RG_CNH', arquivo('application/pdf'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(itemDo('RG_CNH').textContent).toContain(
      'Arquivo maior que 5 MB. Envie um arquivo menor.',
    );

    enviar.mockRejectedValueOnce({ status: 404, mensagem: 'link invalido' });
    const falhou = vi.fn();
    fixture.componentInstance.falhou.subscribe(falhou);
    escolher('CPF', arquivo('application/pdf'));
    await fixture.whenStable();

    expect(falhou).toHaveBeenCalledWith({ tipo: 'LINK_INVALIDO' });
  });
});
