import { Injectable } from '@nestjs/common';
import { LimiteTentativasService } from '../limite-tentativas/limite-tentativas.guard';
import { LimiteExcedidoException } from '../comum/limite-excedido';

// Limites do candidato (contrato 6.4 e 6.6). Falha de token conta por IP; cada envio conta por link.
const MAX_FALHAS_TOKEN_IP = 20;
const JANELA_FALHAS_TOKEN_MS = 15 * 60 * 1000;
const MAX_ENVIOS_POR_LINK = 20;
const JANELA_ENVIOS_MS = 60 * 60 * 1000;

const chaveFalhasIp = (ip: string) => `pub-ip:${ip}`;
const chaveEnviosLink = (hash: string) => `pub-link:${hash}`;

@Injectable()
export class LimiteCandidato {
  constructor(private readonly limite: LimiteTentativasService) {}

  // IP que estourou as falhas de token fica bloqueado para TODA requisicao, ate com link valido.
  exigirIpLiberado(ip: string): void {
    this.exigir(chaveFalhasIp(ip), MAX_FALHAS_TOKEN_IP);
  }

  registrarFalhaDeToken(ip: string): void {
    this.limite.registrarFalha([chaveFalhasIp(ip)], JANELA_FALHAS_TOKEN_MS);
  }

  // Cada envio conta, aceito ou nao. A chave e so o hash do token, nunca o token.
  contarEnvio(hash: string): void {
    const chave = chaveEnviosLink(hash);
    this.exigir(chave, MAX_ENVIOS_POR_LINK);
    this.limite.registrarFalha([chave], JANELA_ENVIOS_MS);
  }

  private exigir(chave: string, maximo: number): void {
    const espera = this.limite.restante(chave, maximo);
    if (espera > 0) throw new LimiteExcedidoException(espera);
  }
}
