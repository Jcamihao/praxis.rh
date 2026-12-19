import { somarDias } from '../../comum/datas';

// Motor puro do checklist de admissao (plano DP fase 1, task 5; spec bloco B). O template do
// sistema e fechado e todo passo nasce com prazo e papel — "passo sem dono e sem prazo nao
// entra" e invariante da constante, nao opcao do cliente. A empresa ajusta offsets e desliga
// passo (ParametroEmpresa); a instancia grava as datas-alvo no banco (task 6).

export type PassoTemplate = {
  codigo: string;
  titulo: string;
  offsetDias: number;
  papel: 'ADMIN' | 'ANALISTA';
};

export type TemplateChecklist = {
  codigo: 'ADMISSAO' | 'DESLIGAMENTO';
  passos: readonly PassoTemplate[];
};

// Os 5 passos da spec B para admissao, contados da data do evento (completamento da admissao).
export const TEMPLATE_ADMISSAO: TemplateChecklist = {
  codigo: 'ADMISSAO',
  passos: [
    {
      codigo: 'ASO_ADMISSIONAL',
      titulo: 'ASO admissional',
      offsetDias: 0,
      papel: 'ANALISTA',
    },
    {
      codigo: 'CONTRATO_ASSINADO',
      titulo: 'Contrato assinado',
      offsetDias: 2,
      papel: 'ADMIN',
    },
    {
      codigo: 'CADASTRO_CBO_SINDICATO',
      titulo: 'Cadastro CBO/sindicato',
      offsetDias: 3,
      papel: 'ANALISTA',
    },
    {
      codigo: 'BENEFICIOS',
      titulo: 'Beneficios',
      offsetDias: 5,
      papel: 'ANALISTA',
    },
    {
      codigo: 'COMUNICACAO_GESTOR',
      titulo: 'Comunicacao ao gestor',
      offsetDias: 0,
      papel: 'ADMIN',
    },
  ],
};

// Os 4 passos do desligamento (spec H), contados do fato (dataDesligamento). O passo do eSocial
// usa o offset-base 10 aqui; a instancia do H troca pelo 7o dia util do mes seguinte.
export const TEMPLATE_DESLIGAMENTO: TemplateChecklist = {
  codigo: 'DESLIGAMENTO',
  passos: [
    {
      codigo: 'VERBAS_RESCISORIAS',
      titulo: 'Pagamento das verbas rescisorias (ate o 10o dia)',
      offsetDias: 10,
      papel: 'ANALISTA',
    },
    {
      codigo: 'FGTS_LIBERACAO',
      titulo: 'Guias e liberacao do FGTS (TRCT/chave de conectividade)',
      offsetDias: 10,
      papel: 'ANALISTA',
    },
    {
      codigo: 'DOCUMENTOS_COMPROVANTES',
      titulo: 'Entrega de comprovantes e formularios ao trabalhador',
      offsetDias: 10,
      papel: 'ANALISTA',
    },
    {
      codigo: 'ESOCIAL_S2299',
      titulo: 'Evento S-2299 no eSocial (ate o 7o dia util do mes seguinte)',
      offsetDias: 10,
      papel: 'ANALISTA',
    },
  ],
};

export type ParametroEmpresa = {
  desativados: readonly string[];
  offsetsDias: Readonly<Record<string, number>>;
};

export const PARAMETRO_NEUTRO: ParametroEmpresa = {
  desativados: [],
  offsetsDias: {},
};

export type EventoInstanciavel = {
  template: TemplateChecklist;
  eventoId: string;
  dataEvento: string;
};

export type PassoInstanciado = {
  codigo: string;
  titulo: string;
  alvoEm: string;
  papel: 'ADMIN' | 'ANALISTA';
};

// Instancia o template sobre o evento. Regras: passo desativado nao nasce; offset da empresa
// SUBSTITUI o do template; chave de offset que nao e passo do template e ignorada em seguranca
// (parametro velho sobrevivendo a template novo).
export function instanciar(
  evento: EventoInstanciavel,
  parametro: ParametroEmpresa,
): PassoInstanciado[] {
  const desativados = new Set(parametro.desativados);
  const passos: PassoInstanciado[] = [];
  for (const passo of evento.template.passos) {
    if (desativados.has(passo.codigo)) continue;
    const offset = parametro.offsetsDias[passo.codigo] ?? passo.offsetDias;
    passos.push({
      codigo: passo.codigo,
      titulo: passo.titulo,
      alvoEm: somarDias(evento.dataEvento, offset),
      papel: passo.papel,
    });
  }
  return passos;
}
