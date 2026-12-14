import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Type } from '@angular/core';
import { AbrirAdmissaoUseCase } from '../../aplicacao/abrir-admissao.use-case';
import { EnviarDocumentoUseCase } from '../../aplicacao/enviar-documento.use-case';
import { SalvarDadosUseCase } from '../../aplicacao/salvar-dados.use-case';
import { SalvarDadosFolhaUseCase } from '../../aplicacao/salvar-dados-folha.use-case';
import { TokenDoLink } from '../../aplicacao/token-do-link';
import type {
  AdmissaoPublica,
  DadosPublicos,
  DocumentoPublico,
} from '../../dominio/admissao-publica';
import { TelaCandidato } from './tela-candidato';
import { ListaDocumentos } from './lista-documentos/lista-documentos';
import { TelaDadosFolha } from './tela-dados-folha/tela-dados-folha';
import { TelaDadosPessoais } from './tela-dados-pessoais/tela-dados-pessoais';

const TOKEN = 'TOKEN-SECRETO-DE-TESTE-0123456789';

const dadosCompletos: DadosPublicos = {
  nome: 'Lucas Ferreira',
  cpf: '52998224725',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100',
  telefone: '11999990000',
};

const admissao = (extra: Partial<AdmissaoPublica> = {}): AdmissaoPublica => ({
  empresaNome: 'Padaria Trigo Bom Ltda.',
  cargo: 'Auxiliar de padeiro',
  diasAteInicio: 7,
  aberta: true,
  perfil: 'PESSOA',
  dados: { ...dadosCompletos, cpf: '', rg: '' },
  documentos: [],
  ...extra,
});

const enviado: DocumentoPublico[] = [
  { tipo: 'CPF', obrigatorio: true, situacao: 'ENVIADO' },
];

describe('TelaCandidato', () => {
  const abrir = vi.fn<() => Promise<AdmissaoPublica>>();
  const salvar = vi.fn();
  const salvarFolha = vi.fn();
  const enviar = vi.fn();
  let fixture: ComponentFixture<TelaCandidato>;
  let elemento: HTMLElement;

  const instanciaDo = <T>(tipo: Type<T>): T =>
    fixture.debugElement.query(By.directive(tipo)).componentInstance as T;

  const estabilizar = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const montar = async (token: string | null = TOKEN) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AbrirAdmissaoUseCase, useValue: { executar: abrir } },
        { provide: SalvarDadosUseCase, useValue: { executar: salvar } },
        {
          provide: SalvarDadosFolhaUseCase,
          useValue: { executar: salvarFolha },
        },
        { provide: EnviarDocumentoUseCase, useValue: { executar: enviar } },
      ],
    });
    if (token) TestBed.inject(TokenDoLink).definir(token);
    fixture = TestBed.createComponent(TelaCandidato);
    elemento = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await estabilizar();
  };

  const clicarBotao = async (texto: string) => {
    [...elemento.querySelectorAll('button')]
      .find((botao) => (botao.textContent ?? '').includes(texto))!
      .click();
    await estabilizar();
  };

  beforeEach(() => {
    abrir.mockReset();
    salvar.mockReset();
    enviar.mockReset();
  });

  it('confirmação mostra o subtexto do design sobre reenvio', async () => {
    abrir.mockResolvedValue(
      admissao({
        dados: {
          nome: 'Lucas Ferreira',
          cpf: '52998224725',
          rg: '12.345.678-9',
          nascimento: '1990-05-17',
          endereco: 'Rua Exemplo, 100',
          telefone: '11999990000',
        },
        documentos: [{ tipo: 'CPF', obrigatorio: true, situacao: 'ENVIADO' }],
      }),
    );
    await montar();

    expect(elemento.textContent).toContain(
      'Se o RH pedir, você pode reenviar qualquer documento por este mesmo link.',
    );
  });

  it('link inválido tem um h1 com o texto de link indisponível', async () => {
    await montar(null);

    expect(elemento.querySelector('h1')?.textContent).toContain(
      'Este link não está mais disponível.',
    );
  });

  it('enquanto abre, o carregamento anuncia para leitor de tela e mostra os três pontos', async () => {
    abrir.mockReturnValue(new Promise(() => undefined));
    await montar();

    const carregando = elemento.querySelector('.carregando');
    expect(carregando?.getAttribute('role')).toBe('status');
    expect(carregando?.getAttribute('aria-busy')).toBe('true');
    expect(carregando?.querySelectorAll('.pontos i')).toHaveLength(3);
    expect(carregando?.textContent).toContain('Abrindo sua admissão…');
  });

  it('erro de abertura mostra o sinal cortado no círculo acima do aviso', async () => {
    abrir.mockRejectedValue({ status: 500, mensagem: 'falhou' });
    await montar();

    expect(
      elemento.querySelector('.falha prax-tela-estado prax-icone'),
    ).not.toBeNull();
    expect(
      elemento.querySelector('.falha prax-tela-estado h2')?.textContent,
    ).toContain('Não foi possível');
  });

  it('lista vazia no passo de documentos mostra a mensagem, sem ir para confirmação', async () => {
    abrir.mockResolvedValue(
      admissao({
        dados: {
          nome: 'Lucas Ferreira',
          cpf: '52998224725',
          rg: '12.345.678-9',
          nascimento: '1990-05-17',
          endereco: 'Rua Exemplo, 100',
          telefone: '11999990000',
        },
        documentos: [],
      }),
    );
    await montar();

    expect(elemento.textContent).toContain(
      'Nenhum documento para enviar. Fale com o RH.',
    );
    expect(elemento.textContent).not.toContain('Tudo certo');
  });

  it('sem token em memória mostra link inválido e não chama a API', async () => {
    await montar(null);

    expect(abrir).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain(
      'Este link não está mais disponível.',
    );
  });

  it('404 na abertura mostra a mesma tela de link inválido, sem o token no DOM', async () => {
    abrir.mockRejectedValue({ status: 404, mensagem: 'link invalido' });
    await montar();

    expect(elemento.textContent).toContain(
      'Este link não está mais disponível.',
    );
    expect(elemento.textContent).toContain(
      'Fale com o RH da empresa para receber um novo.',
    );
    expect(document.body.innerHTML).not.toContain(TOKEN);
    expect(elemento.querySelector('form')).toBeNull();
  });

  it('admissão fechada mostra o aviso e nenhum campo', async () => {
    abrir.mockResolvedValue(admissao({ aberta: false }));
    await montar();

    expect(elemento.textContent).toContain('Recebemos seus dados.');
    expect(elemento.textContent).toContain(
      'Não é mais preciso enviar nada por aqui. Fale com o RH se tiver dúvida.',
    );
    expect(elemento.querySelector('input')).toBeNull();
  });

  it('tudo certo mostra a confirmação e a palavra aprovado nunca aparece', async () => {
    abrir.mockResolvedValue(
      admissao({
        dados: dadosCompletos,
        documentos: enviado,
      }),
    );
    await montar();

    expect(elemento.textContent).toContain(
      'Tudo certo. Seu RH vai conferir os documentos.',
    );
    expect(elemento.textContent?.toLowerCase()).not.toContain('aprovado');
  });

  it('confirmação lista os obrigatórios enviados e deixa Ver meus documentos desativado', async () => {
    abrir.mockResolvedValue(
      admissao({ dados: dadosCompletos, documentos: enviado }),
    );
    await montar();

    expect(elemento.querySelector('.resumo')?.textContent).toContain('CPF');
    expect(
      elemento.querySelector<HTMLButtonElement>('button.secundario')?.disabled,
    ).toBe(true);
  });

  it('erro de rede na abertura mostra tentar de novo e repete sem perder o token', async () => {
    abrir
      .mockRejectedValueOnce({
        status: 0,
        mensagem:
          'Sem conexão com o servidor. Confira a internet e tente de novo.',
      })
      .mockResolvedValueOnce(admissao());
    await montar();

    expect(elemento.textContent).toContain(
      'Não foi possível abrir agora. Tente de novo.',
    );
    await clicarBotao('Tentar de novo');

    expect(abrir).toHaveBeenCalledTimes(2);
    expect(TestBed.inject(TokenDoLink).obter()).toBe(TOKEN);
    expect(elemento.querySelector('prax-dados-pessoais')).toBeTruthy();
  });

  it('429 na abertura mostra a espera do Retry-After', async () => {
    abrir.mockRejectedValue({
      status: 429,
      mensagem: '',
      retryAfterSegundos: 30,
    });
    await montar();

    expect(elemento.textContent).toContain(
      'Muitas tentativas. Tente de novo em 30 segundos.',
    );
  });

  it('409 de admissão fechada durante o envio leva à tela de fechada', async () => {
    abrir.mockResolvedValue(admissao());
    await montar();

    instanciaDo(TelaDadosPessoais).falhou.emit({ tipo: 'FECHADA' });
    await estabilizar();

    expect(elemento.textContent).toContain('Recebemos seus dados.');
    expect(elemento.querySelector('input')).toBeNull();
  });

  it('salvar dados com sucesso leva direto a documentos', async () => {
    abrir.mockResolvedValue(admissao());
    await montar();

    instanciaDo(TelaDadosPessoais).atualizada.emit(
      admissao({
        dados: dadosCompletos,
        documentos: [{ tipo: 'CPF', obrigatorio: true, situacao: 'FALTA' }],
      }),
    );
    await estabilizar();

    expect(elemento.querySelector('prax-lista-documentos')).toBeTruthy();
    expect(elemento.querySelector('prax-dados-pessoais')).toBeNull();
  });

  it('último documento obrigatório enviado leva à confirmação', async () => {
    abrir.mockResolvedValue(
      admissao({
        dados: dadosCompletos,
        documentos: [{ tipo: 'CPF', obrigatorio: true, situacao: 'FALTA' }],
      }),
    );
    await montar();

    instanciaDo(ListaDocumentos).atualizada.emit(
      admissao({ dados: dadosCompletos, documentos: enviado }),
    );
    await estabilizar();

    expect(elemento.textContent).toContain(
      'Tudo certo. Seu RH vai conferir os documentos.',
    );
  });

  describe('perfil PESSOA_FOLHA', () => {
    const comFolha = (extra: Partial<AdmissaoPublica> = {}) =>
      admissao({
        perfil: 'PESSOA_FOLHA',
        dados: dadosCompletos,
        documentos: [{ tipo: 'CPF', obrigatorio: true, situacao: 'FALTA' }],
        ...extra,
      });
    const semCpf = () => comFolha({ dados: { ...dadosCompletos, cpf: '' } });

    it('depois dos dados vai para a folha, com 2 de 3', async () => {
      abrir.mockResolvedValue(semCpf());
      await montar();
      instanciaDo(TelaDadosPessoais).atualizada.emit(comFolha());
      await estabilizar();

      expect(elemento.querySelector('prax-dados-folha')).toBeTruthy();
      expect(elemento.querySelector('.numero')?.textContent).toContain(
        '2 de 3',
      );
    });

    it('os dados pessoais dizem 1 de 3', async () => {
      abrir.mockResolvedValue(semCpf());
      await montar();

      expect(elemento.querySelector('.numero')?.textContent).toContain(
        '1 de 3',
      );
    });

    it('PESSOA vai direto para documentos, sem folha nem link', async () => {
      abrir.mockResolvedValue(
        admissao({
          dados: dadosCompletos,
          documentos: [{ tipo: 'CPF', obrigatorio: true, situacao: 'FALTA' }],
        }),
      );
      await montar();

      expect(elemento.querySelector('prax-dados-folha')).toBeNull();
      expect(elemento.querySelector('prax-lista-documentos')).toBeTruthy();
      expect(elemento.querySelector('.link-folha')).toBeNull();
      expect(elemento.querySelector('.numero')?.textContent).toContain(
        '2 de 2',
      );
    });

    it('pular leva a documentos, com 3 de 3', async () => {
      abrir.mockResolvedValue(comFolha());
      await montar();
      await clicarBotao('Pular por agora');

      expect(elemento.querySelector('prax-lista-documentos')).toBeTruthy();
      expect(elemento.querySelector('.numero')?.textContent).toContain(
        '3 de 3',
      );
      expect(salvarFolha).not.toHaveBeenCalled();
    });

    it('o link Dados para folha reabre a etapa depois de pular', async () => {
      abrir.mockResolvedValue(comFolha());
      await montar();
      await clicarBotao('Pular por agora');
      await clicarBotao('Dados para folha');

      expect(elemento.querySelector('prax-dados-folha')).toBeTruthy();
    });

    it('salvar a folha não volta a ela e mostra o link na confirmação', async () => {
      abrir.mockResolvedValue(comFolha());
      await montar();
      instanciaDo(TelaDadosFolha).atualizada.emit(
        comFolha({
          folha: {
            pis: '12345678919',
            banco: null,
            dependentes: null,
            escolaridade: null,
          },
          documentos: enviado,
        }),
      );
      await estabilizar();

      expect(elemento.querySelector('prax-dados-folha')).toBeNull();
      expect(elemento.textContent).toContain('Tudo certo.');
      expect(elemento.querySelector('.link-folha')).toBeTruthy();
    });
  });
});
