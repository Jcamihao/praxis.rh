import { diaComoData } from '../../pessoas/regras';

// Dia civil AAAA-MM-DD como a coluna @db.Date guarda (meia-noite UTC).
export const diaParaData = (dia: string): Date => diaComoData(dia);
