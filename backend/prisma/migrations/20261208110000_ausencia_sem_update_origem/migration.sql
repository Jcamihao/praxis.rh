-- Revisao de pedidos de ausencia: o service nunca altera "origem" (nasce no INSERT e fica). Tira UPDATE da coluna do grant do runtime.
-- Restam UPDATE so em inicio, fim, situacao, observacao, canceladoEm, decididoPorId, decididoEm e motivoRecusa.
REVOKE UPDATE ("origem") ON "Ausencia" FROM praxis_rh_app;
