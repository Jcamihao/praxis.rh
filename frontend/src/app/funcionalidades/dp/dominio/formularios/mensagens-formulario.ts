/** Campo com erro: chave é o nome do campo do formulário; valor é o texto já pronto (sem eco do dado). */
export type ErrosFormulario<Campo extends string> = Partial<
  Record<Campo, string>
>;

export const MENSAGENS_FORMULARIO = {
  escolhaPessoa: 'Escolha a pessoa.',
  escolhaEspecie: 'Escolha a espécie.',
  informeInicio: 'Informe a data de início.',
  dataInvalida: 'Data inválida. Use dd/mm/aaaa.',
  fimAnteriorAoInicio: 'Fim anterior ao início.',
  observacaoClinica: 'Observação com conteúdo clínico.',
  dataHoraInvalida: 'Data e hora inválidas. Use dd/mm/aaaa hh:mm.',
  escolhaTipo: 'Escolha o tipo.',
  escolhaResultado: 'Escolha o resultado.',
  informeEmissor: 'Informe o emissor.',
  informeNatureza: 'Informe a natureza.',
  naturezaClinica: 'Natureza com conteúdo clínico.',
  escolhaEmpresa: 'Escolha a empresa.',
  escolhaGrau: 'Escolha o grau de risco.',
  informeAgentes: 'Informe os agentes.',
  agentesClinicos: 'Agentes com conteúdo clínico.',
  escolhaRegra: 'Escolha a regra.',
  ateCaracteres: (limite: number): string => `Use até ${limite} caracteres.`,
} as const;
