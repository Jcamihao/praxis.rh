window.PX = {
  people: [
    ['Ana Ribeiro','Produto','Product designer','presente','08:41','mar 2022','Henrique Alves','18 dias','+6h'],
    ['Bruno Carvalho','Engenharia','Dev back-end','atrasado','09:27','ago 2023','Henrique Alves','12 dias','+14h'],
    ['Camila Duarte','Comercial','Executiva de contas','presente','08:12','jan 2021','Larissa Costa','30 dias','+2h'],
    ['Diego Martins','Engenharia','Dev front-end','ferias','—','jun 2022','Henrique Alves','8 dias','0h'],
    ['Eduarda Lima','Operações','Analista de operações','presente','07:58','out 2023','Isabela Rocha','14 dias','+9h'],
    ['Felipe Souza','Comercial','SDR','atrasado','09:14','fev 2024','Larissa Costa','6 dias','−3h'],
    ['Gabriela Nunes','Pessoas','Analista de RH','presente','08:30','abr 2022','Natália Freitas','20 dias','+1h'],
    ['Isabela Rocha','Operações','Coordenadora de operações','ausente','—','mai 2021','Marina Santos','16 dias','+4h'],
    ['João Pedro Melo','Produto','Product manager','atrasado','09:48','nov 2022','Marina Santos','10 dias','−6h'],
    ['Natália Freitas','Pessoas','Business partner','presente','07:52','jan 2022','Marina Santos','22 dias','+5h'],
  ].map(([name, dept, role, status, entrada, since, manager, vacation, bank]) => ({ name, dept, role, status, entrada, since, manager, vacation, bank })),
  admissions: [
    ['Juliana Prado','Clínica Vida Plena','Recepcionista',-2,'aguardando','Nenhum documento enviado'],
    ['Rodrigo Siqueira','Construtora Base Forte','Mestre de obras',-1,'conferencia','RG ilegível, aguardando reenvio'],
    ['Lucas Ferreira','Padaria Trigo Bom Ltda.','Auxiliar de padeiro',4,'conferencia','3 documentos para conferir'],
    ['Carolina Mendes','Clínica Vida Plena','Técnica de enfermagem',5,'conferencia','1 documento para conferir'],
    ['Thiago Nascimento','Mercado Bom Preço','Operador de caixa',7,'aguardando','Dados pessoais e 5 documentos'],
    ['Beatriz Lopes','Ótica Visão Clara','Vendedora',12,'completa','Tudo aprovado. Falta exportar'],
    ['Gustavo Ramos','Padaria Trigo Bom Ltda.','Entregador',-13,'exportada',''],
    ['André Pacheco','Mercado Bom Preço','Repositor',9,'cancelada',''],
  ].map(([name, empresa, cargo, d, status, falta]) => ({ name, empresa, cargo, d, status, falta })),
  docs: [['RG ou CNH',1,'aprovado'],['CPF',1,'aprovado'],['Comprovante de residência',1,'conferir'],['Foto 3x4',0,'falta'],['Carteira de trabalho',1,'conferir'],['Título de eleitor',0,'falta'],['Certidão de nascimento ou casamento',1,'conferir']],
};
window.diasLabel = n => n === 0 ? 'começa hoje' : n > 0 ? 'começa em ' + n + (n === 1 ? ' dia' : ' dias') : 'atrasada há ' + (-n) + (n === -1 ? ' dia' : ' dias');

window.TAGOF = { presente: ['Presente','blue'], atrasado: ['Atrasado','yellow'], ausente: ['Ausente',null,true], ferias: ['Em férias','periwinkle'],
  aguardando: ['Aguardando candidato','yellow'], conferencia: ['Em conferência','yellow'], completa: ['Completa','blue'], exportada: ['Exportada','periwinkle'], cancelada: ['Cancelada','gray'],
  falta: ['Falta',null,true], conferir: ['Para conferir','yellow'], aprovado: ['Aprovado','blue'], ilegivel: ['Ilegível','pink'], enviado: ['Enviado','blue'] };
window.StatusTag = function ({ s, size }) { const [l, t, dash] = TAGOF[s] || [s, 'gray']; return React.createElement(DS.Tag, { tone: t || 'gray', dashed: !!dash, style: size === 'sm' ? { fontSize: 13 } : undefined }, l); };
