import { brParaIso } from '../../../compartilhado/data-br';
import { centavosDoTexto } from './folha';
import {
  bpsDoPercentual,
  falha,
  inteiroDoTexto,
  ok,
  percentualDoBps,
  textoDeCentavos,
  type Resultado,
} from './leitura-campos';
import { partesDoTeto, tetoDasPartes } from './teto-he';

export type TipoPensao = 'nao' | 'PERCENTUAL' | 'FIXO';

export type PencaoFolha =
  | { tipo: 'PERCENTUAL'; percentualBps: number }
  | { tipo: 'FIXO'; valorCentavos: number };

export const TIPOS_CHAVE_PIX_FOLHA = [
  'CPF',
  'CNPJ',
  'EMAIL',
  'TELEFONE',
  'ALEATORIA',
] as const;

export type TipoChavePixFolha = (typeof TIPOS_CHAVE_PIX_FOLHA)[number];

export type ChavePixFolha = {
  tipo: TipoChavePixFolha;
  valor: string;
};

export type DadosBancariosFolha = {
  banco: string;
  agencia: string;
  conta: string;
  chavePix?: ChavePixFolha;
};

export type VigenciaSalarial = {
  id: string;
  desde: string;
  ate: string | null;
  valorCentavos: number;
};

export type DependenteFolha = {
  id: string;
  nome: string;
  cpf: string;
  paraIrrf: boolean;
  paraSalarioFamilia: boolean;
  desde: string;
  ate: string | null;
};

export type MestreFolha = {
  id: string;
  vinculoId: string;
  cbo: string;
  sindicato: string | null;
  minutosMensais: number;
  adicionalHe50Bps: number;
  adicionalHe100Bps: number;
  adicionalNoturnoBps: number;
  horaNoturnaMinutos: number;
  noturnoDas: string;
  noturnoAte: string;
  limiteHeMensalMinutos: number | null;
  tetoHeMensalMinutos: number | null;
  usaBancoDeHoras: boolean;
  insalubridadeBps: number | null;
  periculosidadeBps: number | null;
  pencao: PencaoFolha | null;
  dadosBancarios: DadosBancariosFolha | null;
  vtValorCentavos: number | null;
  beneficioValorCentavos: number | null;
  convencaoFolhaId: string | null;
  salarios: VigenciaSalarial[];
  dependentes: DependenteFolha[];
};

export type MestreGerado = MestreFolha & { faltando: FaltandoMestre[] };

export type FaltandoMestre = 'salario' | 'banco' | 'dependentes';

/** Rótulos do A2 "Falta preencher": só salário é obrigatório (design conn A2). */
export const FALTANDO_MESTRE_INFORMACAO: Record<
  FaltandoMestre,
  { rotulo: string; dica: string }
> = {
  salario: { rotulo: 'Salário', dica: 'Obrigatório' },
  banco: { rotulo: 'Dados bancários', dica: 'Só para consulta' },
  dependentes: {
    rotulo: 'Dependentes',
    dica: 'Confira IRRF e salário-família',
  },
};

type ParametrosCalculo = Pick<
  CorpoGravarMestre,
  | 'minutosMensais'
  | 'adicionalHe50Bps'
  | 'adicionalHe100Bps'
  | 'adicionalNoturnoBps'
  | 'horaNoturnaMinutos'
  | 'noturnoDas'
  | 'noturnoAte'
  | 'limiteHeMensalMinutos'
  | 'tetoHeMensalMinutos'
  | 'usaBancoDeHoras'
  | 'insalubridadeBps'
  | 'periculosidadeBps'
>;

export type CorpoGravarMestre = {
  cbo: string;
  sindicato: string;
  minutosMensais: number;
  adicionalHe50Bps: number;
  adicionalHe100Bps: number;
  adicionalNoturnoBps: number;
  horaNoturnaMinutos: number;
  noturnoDas: string;
  noturnoAte: string;
  limiteHeMensalMinutos: number | null;
  tetoHeMensalMinutos: number | null;
  usaBancoDeHoras: boolean;
  insalubridadeBps: number | null;
  periculosidadeBps: number | null;
  pencao: PencaoFolha | null;
  dadosBancarios: DadosBancariosFolha | null;
  vtValorCentavos: number | null;
  beneficioValorCentavos: number | null;
  convencaoFolhaId: string | null;
  salario?: { valorCentavos: number; desde: string };
};

/** Tudo em texto, como a pessoa digita, salvo o banco de horas (liga/desliga). Salário e data do novo valor são opcionais. */
export type FormularioFolhaPessoa = {
  cbo: string;
  sindicato: string;
  minutosMensais: string;
  he50: string;
  he100: string;
  noturno: string;
  horaNoturna: string;
  noturnoDas: string;
  noturnoAte: string;
  limiteHe: string;
  tetoHoras: string;
  tetoMinutos: string;
  usaBancoDeHoras: boolean;
  insalubridade: string;
  periculosidade: string;
  pensao: TipoPensao;
  pensaoValor: string;
  banco: string;
  agencia: string;
  conta: string;
  chavePixTipo: string;
  chavePixValor: string;
  convencaoFolhaId: string;
  vt: string;
  beneficio: string;
  salarioValor: string;
  salarioData: string;
};

export type CampoTextoFolhaPessoa = Exclude<
  keyof FormularioFolhaPessoa,
  'pensao' | 'usaBancoDeHoras'
>;

export const FORMULARIO_FOLHA_VAZIO: FormularioFolhaPessoa = {
  cbo: '',
  sindicato: '',
  minutosMensais: '13200',
  he50: '50',
  he100: '100',
  noturno: '20',
  horaNoturna: '52',
  noturnoDas: '22:00',
  noturnoAte: '05:00',
  limiteHe: '2640',
  tetoHoras: '',
  tetoMinutos: '',
  usaBancoDeHoras: false,
  insalubridade: '',
  periculosidade: '',
  pensao: 'nao',
  pensaoValor: '',
  banco: '',
  agencia: '',
  conta: '',
  chavePixTipo: '',
  chavePixValor: '',
  convencaoFolhaId: '',
  vt: '',
  beneficio: '',
  salarioValor: '',
  salarioData: '',
};

export function formularioDoMestre(mestre: MestreFolha): FormularioFolhaPessoa {
  return {
    cbo: mestre.cbo,
    sindicato: mestre.sindicato ?? '',
    minutosMensais: String(mestre.minutosMensais),
    he50: percentualDoBps(mestre.adicionalHe50Bps),
    he100: percentualDoBps(mestre.adicionalHe100Bps),
    noturno: percentualDoBps(mestre.adicionalNoturnoBps),
    horaNoturna: String(mestre.horaNoturnaMinutos),
    noturnoDas: mestre.noturnoDas,
    noturnoAte: mestre.noturnoAte,
    limiteHe: textoOpcional(mestre.limiteHeMensalMinutos, String),
    ...tetoDoMestre(mestre.tetoHeMensalMinutos),
    usaBancoDeHoras: mestre.usaBancoDeHoras,
    insalubridade: textoOpcional(mestre.insalubridadeBps, percentualDoBps),
    periculosidade: textoOpcional(mestre.periculosidadeBps, percentualDoBps),
    ...pensaoDoMestre(mestre.pencao),
    banco: mestre.dadosBancarios?.banco ?? '',
    agencia: mestre.dadosBancarios?.agencia ?? '',
    conta: mestre.dadosBancarios?.conta ?? '',
    chavePixTipo: mestre.dadosBancarios?.chavePix?.tipo ?? '',
    chavePixValor: mestre.dadosBancarios?.chavePix?.valor ?? '',
    convencaoFolhaId: mestre.convencaoFolhaId ?? '',
    vt: textoOpcional(mestre.vtValorCentavos, textoDeCentavos),
    beneficio: textoOpcional(mestre.beneficioValorCentavos, textoDeCentavos),
    salarioValor: '',
    salarioData: '',
  };
}

export function montarGravacao(
  formulario: FormularioFolhaPessoa,
): Resultado<CorpoGravarMestre> {
  const cbo = formulario.cbo.trim();
  if (!/^\d{6}$/.test(cbo)) return falha('CBO precisa de 6 dígitos.');
  const parametros = lerParametros(formulario);
  if (!parametros.ok) return parametros;
  const pencao = lerPensao(formulario);
  if (!pencao.ok) return pencao;
  const dados = lerDadosBancarios(formulario);
  if (!dados.ok) return dados;
  const valores = lerValores(formulario);
  if (!valores.ok) return valores;
  const salario = lerSalario(formulario);
  if (!salario.ok) return salario;
  return ok({
    cbo,
    sindicato: formulario.sindicato.trim(),
    ...parametros.valor,
    pencao: pencao.valor,
    dadosBancarios: dados.valor,
    ...valores.valor,
    convencaoFolhaId: formulario.convencaoFolhaId || null,
    ...(salario.valor && { salario: salario.valor }),
  });
}

function textoOpcional<T>(valor: T | null, formata: (v: T) => string): string {
  return valor === null ? '' : formata(valor);
}

function tetoDoMestre(
  minutos: number | null,
): Pick<FormularioFolhaPessoa, 'tetoHoras' | 'tetoMinutos'> {
  const partes = partesDoTeto(minutos);
  return { tetoHoras: partes.horas, tetoMinutos: partes.minutos };
}

function pensaoDoMestre(
  pencao: PencaoFolha | null,
): Pick<FormularioFolhaPessoa, 'pensao' | 'pensaoValor'> {
  if (!pencao) return { pensao: 'nao', pensaoValor: '' };
  if (pencao.tipo === 'PERCENTUAL') {
    return {
      pensao: 'PERCENTUAL',
      pensaoValor: percentualDoBps(pencao.percentualBps),
    };
  }
  return { pensao: 'FIXO', pensaoValor: textoDeCentavos(pencao.valorCentavos) };
}

function lerParametros(f: FormularioFolhaPessoa): Resultado<ParametrosCalculo> {
  const minutos = inteiroDoTexto(f.minutosMensais);
  const he50 = bpsDoPercentual(f.he50);
  const he100 = bpsDoPercentual(f.he100);
  const noturno = bpsDoPercentual(f.noturno);
  const horaNoturna = inteiroDoTexto(f.horaNoturna);
  const limite = textoParaOpcional(f.limiteHe, inteiroDoTexto);
  const teto = tetoDasPartes({ horas: f.tetoHoras, minutos: f.tetoMinutos });
  const insalubridade = textoParaOpcional(f.insalubridade, (t) =>
    bpsDoPercentual(t, 10_000),
  );
  const periculosidade = textoParaOpcional(f.periculosidade, (t) =>
    bpsDoPercentual(t, 10_000),
  );
  if (
    minutos === null ||
    he50 === null ||
    he100 === null ||
    noturno === null ||
    horaNoturna === null ||
    limite === undefined ||
    insalubridade === undefined ||
    periculosidade === undefined
  ) {
    return falha('Confira os parâmetros de cálculo.');
  }
  if (!teto.ok) return teto;
  return ok({
    minutosMensais: minutos,
    adicionalHe50Bps: he50,
    adicionalHe100Bps: he100,
    adicionalNoturnoBps: noturno,
    horaNoturnaMinutos: horaNoturna,
    noturnoDas: f.noturnoDas.trim(),
    noturnoAte: f.noturnoAte.trim(),
    limiteHeMensalMinutos: limite,
    tetoHeMensalMinutos: teto.valor,
    usaBancoDeHoras: f.usaBancoDeHoras,
    insalubridadeBps: insalubridade,
    periculosidadeBps: periculosidade,
  });
}

/** Texto vazio vira null; texto preenchido passa por `ler`, que devolve undefined se inválido. */
function textoParaOpcional<T>(
  texto: string,
  ler: (t: string) => T | null,
): T | null | undefined {
  if (!texto.trim()) return null;
  return ler(texto) ?? undefined;
}

function lerPensao(f: FormularioFolhaPessoa): Resultado<PencaoFolha | null> {
  if (f.pensao === 'nao') return ok(null);
  if (f.pensao === 'PERCENTUAL') {
    const bps = bpsDoPercentual(f.pensaoValor, 10_000);
    return bps && bps > 0
      ? ok({ tipo: 'PERCENTUAL', percentualBps: bps })
      : falha('Confira a pensão.');
  }
  const centavos = centavosDoTexto(f.pensaoValor);
  return centavos
    ? ok({ tipo: 'FIXO', valorCentavos: centavos })
    : falha('Confira a pensão.');
}

function lerDadosBancarios(
  f: FormularioFolhaPessoa,
): Resultado<DadosBancariosFolha | null> {
  const campos = [f.banco.trim(), f.agencia.trim(), f.conta.trim()];
  const chave = lerChavePix(f);
  if (!chave.ok) return chave;
  if (campos.every((c) => !c) && !chave.valor) return ok(null);
  if (campos.some((c) => !c)) return falha('Preencha banco, agência e conta.');
  const [banco, agencia, conta] = campos;
  return ok({
    banco,
    agencia,
    conta,
    ...(chave.valor && { chavePix: chave.valor }),
  });
}

// Chave informativa e opcional: tipo e valor vêm juntos. O valor é conferido no servidor.
function lerChavePix(
  f: FormularioFolhaPessoa,
): Resultado<ChavePixFolha | undefined> {
  const tipo = f.chavePixTipo.trim();
  const valor = f.chavePixValor.trim();
  if (!tipo && !valor) return ok(undefined);
  if (!ehTipoChavePixFolha(tipo)) return falha('Escolha o tipo da chave.');
  if (!valor) return falha('Informe a chave.');
  return ok({ tipo, valor });
}

function ehTipoChavePixFolha(tipo: string): tipo is TipoChavePixFolha {
  return (TIPOS_CHAVE_PIX_FOLHA as readonly string[]).includes(tipo);
}

function lerValores(
  f: FormularioFolhaPessoa,
): Resultado<
  Pick<CorpoGravarMestre, 'vtValorCentavos' | 'beneficioValorCentavos'>
> {
  const vt = textoParaOpcional(f.vt, centavosDoTexto);
  const beneficio = textoParaOpcional(f.beneficio, centavosDoTexto);
  if (vt === undefined || beneficio === undefined)
    return falha('Confira os valores de VT e benefício.');
  return ok({ vtValorCentavos: vt, beneficioValorCentavos: beneficio });
}

function lerSalario(
  f: FormularioFolhaPessoa,
): Resultado<{ valorCentavos: number; desde: string } | null> {
  const valor = f.salarioValor.trim();
  const data = f.salarioData.trim();
  if (!valor && !data) return ok(null);
  if (!valor || !data) return falha('Informe valor e data do salário.');
  const valorCentavos = centavosDoTexto(valor);
  if (!valorCentavos) return falha('Valor do salário inválido.');
  const desde = brParaIso(data);
  if (!desde) return falha('Informe a data completa do salário.');
  return ok({ valorCentavos, desde });
}
