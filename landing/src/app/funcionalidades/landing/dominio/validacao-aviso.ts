import { validarEmail } from '../../../compartilhado/dominio/email';
import type { Regras } from '../../../compartilhado/dominio/regra-validacao';

export const REGRAS_AVISO: Regras = { email: validarEmail };
