import { inject, Injectable } from '@angular/core';
import type {
  AdmissaoPublica,
  Banco,
  CorpoDadosFolha,
  DadosFolhaSalvos,
  Dependente,
} from '../dominio/admissao-publica';
import { somenteDigitos } from '../dominio/cpf';
import type {
  FormularioBanco,
  FormularioDependente,
  FormularioFolha,
} from '../dominio/dados-folha';
import type { ParentescoDependente, TipoConta } from '../dominio/folha-opcoes';
import { RepositorioCandidato } from './repositorio-candidato';

@Injectable({ providedIn: 'root' })
export class SalvarDadosFolhaUseCase {
  private readonly repositorio = inject(RepositorioCandidato);

  executar(
    formulario: FormularioFolha,
    salvo: DadosFolhaSalvos | undefined,
  ): Promise<AdmissaoPublica> {
    return this.repositorio.salvarDadosFolha(corpoDe(formulario, salvo));
  }
}

/** Bloco preenchido vai; bloco vazio limpa o que estava salvo; sem nada salvo, fica fora. */
function corpoDe(
  formulario: FormularioFolha,
  salvo: DadosFolhaSalvos | undefined,
): CorpoDadosFolha {
  const corpo: CorpoDadosFolha = {};
  const pis = decidir(
    formulario.pis.trim() !== '',
    somenteDigitos(formulario.pis),
    salvo?.pis,
  );
  const banco = decidir(
    !bancoVazio(formulario.banco),
    bancoDe(formulario.banco),
    salvo?.banco,
  );
  const dependentes = decidir(
    formulario.dependentes.length > 0,
    formulario.dependentes.map(dependenteDe),
    salvo?.dependentes,
  );
  const escolaridade = decidir(
    formulario.escolaridade !== '',
    formulario.escolaridade,
    salvo?.escolaridade,
  );
  if (pis !== undefined) corpo.pis = pis;
  if (banco !== undefined) corpo.banco = banco;
  if (dependentes !== undefined) corpo.dependentes = dependentes;
  if (escolaridade !== undefined) corpo.escolaridade = escolaridade;
  return corpo;
}

function decidir<T>(
  preenchido: boolean,
  valor: T,
  salvo: T | null | undefined,
): T | null | undefined {
  if (preenchido) return valor;
  return salvo === null || salvo === undefined || estaVazio(salvo)
    ? undefined
    : null;
}

function estaVazio(valor: unknown): boolean {
  return Array.isArray(valor) && valor.length === 0;
}

function bancoVazio(banco: FormularioBanco): boolean {
  return Object.values(banco).every((campo) => campo.trim() === '');
}

function bancoDe(banco: FormularioBanco): Banco {
  return {
    banco: semMascara(banco.banco),
    agencia: semMascara(banco.agencia),
    conta: semMascara(banco.conta),
    tipo: banco.tipo as TipoConta,
  };
}

function dependenteDe(dependente: FormularioDependente): Dependente {
  return {
    nome: dependente.nome.trim(),
    cpf: somenteDigitos(dependente.cpf),
    nascimento: dependente.nascimento,
    parentesco: dependente.parentesco as ParentescoDependente,
  };
}

function semMascara(valor: string): string {
  return valor.replace(/[\s.-]/g, '').toUpperCase();
}
