globalThis.SGFSReleases = [
  {
    version: '1.3.1',
    groups: [{ title: 'Consulta ao CNES', items: [
      'A Administração agora pode consultar os profissionais reais da unidade também em Treinamento.',
      'Confira o ambiente antes de salvar. As mudanças feitas no Treinamento não alteram os cadastros da Produção.',
      'Se a consulta vier incompleta, o sistema avisa e mantém os cadastros como estão.',
    ] }],
  },
  {
    version: '1.3.0',
    groups: [
      { title: 'Estabilidade na rede da Prefeitura', items: [
        'Corrigimos a abertura dos formulários de férias, afastamentos, cadastro manual e banco de horas na rede da Prefeitura.',
        'Se a conexão com a Prefeitura estiver indisponível ao abrir o sistema, você poderá praticar em Treinamento. Os lançamentos feitos ali não passam para a Produção.',
      ] },
      { title: 'Conferência do CNES', items: [
        'O exemplo usado no Treinamento agora inclui os dados de vínculo necessários para conferir o cadastro.',
      ] },
      { title: 'Painel Admin', items: [
        'Em Status do Sistema, a Administração pode verificar os serviços e baixar um diagnóstico para enviar ao suporte em caso de falha.',
        'Os avisos ficam separados por situação. A Administração pode reutilizar modelos e filtrar o histórico por ação e responsável.',
      ] },
    ],
  },
  {
    version: '1.2.6',
    groups: [
      { title: 'Correções', items: ['Completamos os dados de vínculo da amostra usada na conferência do CNES em Treinamento.'] },
      { title: 'Suporte', items: ['Adicionamos um arquivo de diagnóstico para ajudar o suporte a investigar falhas.'] }
    ]
  },
  {
    version: '1.2.5',
    groups: [{ title: 'Correções', items: [
      'Corrigimos a abertura dos formulários de férias, ocorrências, cadastro manual e banco de horas na intranet.'
    ] }]
  },
  {
    version: '1.2.4',
    groups: [
      { title: 'Novas funcionalidades', items: [
        'Cada administrador pode salvar, editar e reutilizar seus próprios modelos de aviso.',
        'O histórico administrativo ganhou filtros por tipo de registro e responsável.',
      ] },
      { title: 'Alterações de aparência', items: [
        'O painel separa os avisos no ar, agendados, rascunhos e encerrados.',
        'A auditoria apresenta ações em linguagem clara e reúne as referências técnicas nos detalhes.',
        'Os avisos publicados aparecem para todos e substituem as orientações permanentes da entrada.',
      ] },
    ],
  },
  {
    version: '1.2.3',
    groups: [
      { title: 'Novas funcionalidades', items: [
        'Modelos editáveis para avisos e opção de retirar a orientação da tela de entrada.',
      ] },
      { title: 'Alterações de aparência', items: [
        'Faixa de avisos abaixo do cabeçalho e seletor de unidades mais legível.',
      ] },
      { title: 'Correções', items: [
        'O botão Fechar encerra a janela de avisos e orientações.',
      ] },
    ],
  },
  {
    version: '1.2.2',
    groups: [
      { title: 'Novas funcionalidades', items: [
        'Avisos imediatos ficam em exibição até serem retirados pela Administração.',
        'O status do sistema mostra separadamente a disponibilidade das APIs, dos servidores e dos bancos.',
      ] },
      { title: 'Correções', items: [
        'O painel indica se cada aviso está agendado, em exibição, encerrado ou retirado e exibe o ano completo das datas.',
      ] },
    ],
  },
  {
    version: '1.2.1',
    groups: [
      { title: 'Alterações de aparência', items: [
        'O cartão de Simulação Rápida aparece identificado como Funcionário na tela inicial.',
        'O histórico de versões e as novidades passaram a agrupar as mudanças por tema.',
      ] },
      { title: 'Correções', items: [
        'O Painel Admin ficou acessível pelo menu principal da Administração.',
      ] },
    ],
  },
  {
    version: '1.2.0',
    groups: [
      { title: 'Novas funcionalidades', items: [
        'Painel Admin para agendar avisos, consultar o estado do sistema e atualizar os links e as orientações da tela de entrada.',
        'Histórico administrativo com filtros por período e ação para consultar eventos já registrados.',
      ] },
    ],
  },
  {
    version: '1.1.2',
    groups: [
      { title: 'Novas funcionalidades', items: [
        'Seletor no cabeçalho para alternar entre Produção e Treinamento. Cada ambiente mantém suas próprias sessões e seus próprios registros.',
      ] },
      { title: 'Alterações de aparência', items: [
        'Melhorias na disposição dos botões do cabeçalho e na largura do rodapé em celulares.',
      ] },
    ],
  },
  {
    version: '1.1.1',
    groups: [
      { title: 'Alterações de aparência', items: [
        'As ações da unidade ficam lado a lado em telas de celular. A redefinição da senha provisória aparece perto da ação Acessar CNES.',
      ] },
    ],
  },
  {
    version: '1.1.0',
    groups: [
      { title: 'Novas funcionalidades', items: [
        'Calendário com um mês completo, opções de paginação e acesso aos detalhes ao selecionar uma marcação.',
        'Histórico de registros de cada profissional em Férias e Cadastros.',
        'Senha provisória individual por unidade, com troca obrigatória no primeiro acesso.',
        'Termos de Uso e Aviso de Privacidade por sessão.',
        'Histórico de versões e aviso de novidades dentro do SGFS.',
      ] },
    ],
  },
  {
    version: '1.0.0',
    groups: [
      { title: 'Infraestrutura', items: [
        'Migração de banco de dados.',
      ] },
    ],
  },
];
