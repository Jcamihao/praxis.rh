import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { RepositorioCandidato } from '../aplicacao/repositorio-candidato';
import { TokenDoLink } from '../aplicacao/token-do-link';
import { RepositorioCandidatoHttp } from './repositorio-candidato.http';

const TOKEN = 'token-secreto-de-teste';
const DADOS_VAZIOS_API = {
  nome: 'Ana',
  cpf: '',
  rg: '',
  nascimento: '',
  endereco: '',
  telefone: '',
};
const RESPOSTA_BASE = {
  empresaNome: 'Empresa',
  perfil: 'PESSOA',
  dados: DADOS_VAZIOS_API,
  documentos: [],
};

describe('RepositorioCandidatoHttp', () => {
  let repositorio: RepositorioCandidato;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioCandidato, useClass: RepositorioCandidatoHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioCandidato);
    httpMock = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenDoLink).definir(TOKEN);
  });

  it('dados que a API manda como null chegam como texto vazio', async () => {
    const promise = repositorio.abrir();

    httpMock.expectOne('/publico/admissao').flush({
      empresaNome: 'Empresa',
      cargo: 'Cargo',
      diasAteInicio: 3,
      aberta: true,
      dados: {
        nome: 'Ana',
        cpf: null,
        rg: null,
        nascimento: null,
        endereco: null,
        telefone: null,
      },
      documentos: [],
    });

    await expect(promise).resolves.toMatchObject({
      dados: {
        nome: 'Ana',
        cpf: '',
        rg: '',
        nascimento: '',
        endereco: '',
        telefone: '',
      },
    });
  });

  it('abrir manda o token no cabeçalho e nunca na URL', async () => {
    const promise = repositorio.abrir();

    const req = httpMock.expectOne('/publico/admissao');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('x-link-token')).toBe(TOKEN);
    expect(req.request.urlWithParams).not.toContain(TOKEN);
    req.flush(RESPOSTA_BASE);

    await expect(promise).resolves.toEqual(RESPOSTA_BASE);
  });

  it('salvar dados manda JSON com o token no cabeçalho', async () => {
    const dados = {
      cpf: '52998224725',
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua Exemplo, 100',
      telefone: '11999990000',
    };
    const promise = repositorio.salvarDados(dados);

    const req = httpMock.expectOne('/publico/admissao/dados');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(dados);
    expect(req.request.headers.get('x-link-token')).toBe(TOKEN);
    req.flush(RESPOSTA_BASE);

    await promise;
  });

  it('enviar documento usa multipart com o campo arquivo', async () => {
    const arquivo = new File(['%PDF-1.4'], 'rg.pdf', {
      type: 'application/pdf',
    });
    const promise = repositorio.enviarDocumento('RG_CNH', arquivo);

    const req = httpMock.expectOne('/publico/admissao/documentos/RG_CNH');
    expect(req.request.method).toBe('PUT');
    const corpo = req.request.body as FormData;
    expect(corpo).toBeInstanceOf(FormData);
    expect(corpo.get('arquivo')).toBeInstanceOf(File);
    expect(req.request.headers.get('x-link-token')).toBe(TOKEN);
    req.flush(RESPOSTA_BASE);

    await promise;
  });

  it('o tipo do documento vai codificado no caminho do envio', async () => {
    const arquivo = new File(['%PDF-1.4'], 'x.pdf', {
      type: 'application/pdf',
    });
    const promise = repositorio.enviarDocumento(
      'CERTIDAO/NASCIMENTO?X',
      arquivo,
    );

    const req = httpMock.expectOne(
      '/publico/admissao/documentos/CERTIDAO%2FNASCIMENTO%3FX',
    );
    req.flush(RESPOSTA_BASE);

    await promise;
  });

  it('sem token nenhuma requisição sai e a falha é 404', async () => {
    TestBed.inject(TokenDoLink).limpar();

    await expect(repositorio.abrir()).rejects.toMatchObject({ status: 404 });
    httpMock.expectNone(() => true);
  });

  it('perfil PESSOA_FOLHA devolve a folha salva como veio da API', async () => {
    const folha = {
      pis: '12345678919',
      banco: null,
      dependentes: [],
      escolaridade: 'MEDIO_COMPLETO',
    };
    const promise = repositorio.abrir();

    httpMock
      .expectOne('/publico/admissao')
      .flush({ ...RESPOSTA_BASE, perfil: 'PESSOA_FOLHA', folha });

    await expect(promise).resolves.toMatchObject({
      perfil: 'PESSOA_FOLHA',
      folha,
    });
  });

  it('resposta sem perfil vale PESSOA', async () => {
    const promise = repositorio.abrir();

    httpMock
      .expectOne('/publico/admissao')
      .flush({ ...RESPOSTA_BASE, perfil: undefined });

    await expect(promise).resolves.toMatchObject({ perfil: 'PESSOA' });
  });

  it('salvar dados da folha manda o corpo com o token no cabeçalho', async () => {
    const promise = repositorio.salvarDadosFolha({
      pis: '12345678919',
      escolaridade: null,
    });

    const req = httpMock.expectOne('/publico/admissao/dados-folha');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      pis: '12345678919',
      escolaridade: null,
    });
    expect(req.request.headers.get('x-link-token')).toBe(TOKEN);
    req.flush({ ...RESPOSTA_BASE, perfil: 'PESSOA_FOLHA' });

    await promise;
  });

  it('salvar dados da folha sem token não manda nada', async () => {
    TestBed.inject(TokenDoLink).limpar();

    await expect(repositorio.salvarDadosFolha({})).rejects.toMatchObject({
      status: 404,
    });
    httpMock.expectNone(() => true);
  });

  it('situação que não é conhecida chega como FALTA, nunca crua', async () => {
    const promise = repositorio.abrir();

    httpMock.expectOne('/publico/admissao').flush({
      ...RESPOSTA_BASE,
      documentos: [{ tipo: 'CPF', obrigatorio: true, situacao: 'APROVADO' }],
    });

    await expect(promise).resolves.toMatchObject({
      documentos: [{ tipo: 'CPF', obrigatorio: true, situacao: 'FALTA' }],
    });
  });
});
