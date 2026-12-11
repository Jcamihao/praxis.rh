import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';

export const CAMPOS_ALTERAVEIS = ['CARGO', 'AREA', 'GESTOR'] as const;
export type CampoAlterado = (typeof CAMPOS_ALTERAVEIS)[number];

export type ValoresDoVinculo = {
  cargo: string;
  area: string | null;
  gestorVinculoId: string | null;
};

// undefined = o pedido nao mexe no campo.
export type ValoresPedidos = Partial<ValoresDoVinculo>;

export type AlteracaoPrevista = {
  campo: CampoAlterado;
  valorAnterior: string | null;
  valorNovo: string | null;
};

const CAMPO_E_CHAVE: { campo: CampoAlterado; chave: keyof ValoresDoVinculo }[] =
  [
    { campo: 'CARGO', chave: 'cargo' },
    { campo: 'AREA', chave: 'area' },
    { campo: 'GESTOR', chave: 'gestorVinculoId' },
  ];

// So o campo realmente diferente do atual vira alteracao. Igual = nenhum evento e nenhum erro.
export function alteracoesPrevistas(
  atual: ValoresDoVinculo,
  pedido: ValoresPedidos,
): AlteracaoPrevista[] {
  return CAMPO_E_CHAVE.flatMap(({ campo, chave }) => {
    const novo = pedido[chave];
    if (novo === undefined || novo === atual[chave]) return [];
    return [{ campo, valorAnterior: atual[chave], valorNovo: novo }];
  });
}

// Vigencia de uma alteracao: nunca no futuro, nunca antes da admissao, nunca depois do desligamento,
// nunca antes da ultima do mesmo campo (sem insercao retroativa nesta versao). Datas AAAA-MM-DD.
export type VigenciaAVerificar = {
  vigenteDesde: string;
  hoje: string;
  dataAdmissao: string;
  ultimaVigencia: string | null;
  dataDesligamento: string | null;
};

export function exigirVigenciaDaAlteracao(v: VigenciaAVerificar): void {
  if (v.vigenteDesde > v.hoje) {
    throw new BadRequestException('vigenteDesde no futuro');
  }
  if (v.vigenteDesde < v.dataAdmissao) {
    throw new BadRequestException('vigenteDesde anterior a dataAdmissao');
  }
  if (v.dataDesligamento !== null && v.vigenteDesde > v.dataDesligamento) {
    throw new BadRequestException('vigencia posterior ao desligamento');
  }
  if (v.ultimaVigencia !== null && v.vigenteDesde < v.ultimaVigencia) {
    throw new UnprocessableEntityException(
      'vigencia anterior a ultima alteracao',
    );
  }
}
