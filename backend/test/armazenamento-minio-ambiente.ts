// Importado antes dos fixtures: o AppModule le PRAXIS_RH_ARMAZENAMENTO no import, por isso o valor
// entra aqui, antes de qualquer outro import do e2e do MinIO.
process.env.PRAXIS_RH_ARMAZENAMENTO = 'minio';
