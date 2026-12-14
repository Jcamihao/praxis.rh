import { Matches } from 'class-validator';

// Hash do conteudo que o usuario viu na tela (GET .../assinatura). O servidor so assina se o
// conteudo de agora ainda tiver esse hash.
export class AssinarDto {
  @Matches(/^[0-9a-f]{64}$/, { message: 'hashConteudo invalido' })
  hashConteudo!: string;
}
