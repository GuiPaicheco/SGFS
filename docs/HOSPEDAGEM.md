# Hospedagem do SGFS

## Ambiente oficial na Prefeitura

O pacote do GitHub contém a interface e os serviços. No servidor da Prefeitura, o gateway Node.js serve o mesmo projeto, encaminha Auth, PostgREST, funções e CNES e conecta os serviços ao PostgreSQL da DAPS. Siga o [guia de implantação](../local/IMPLANTACAO.md).

O ZIP estático usado como página de espera contém HTML, CSS e logotipo. Para ativar o sistema, instale o gateway com o endereço institucional em `SGFS_SITE_URL` e encaminhe esse mesmo caminho no proxy da Prefeitura. Preserve a barra final e o cabeçalho de host. A interface usa URLs relativas para CSS, JavaScript e API.

A TI precisa autorizar o IP de origem do servidor do SGFS no firewall do PostgreSQL e no controle de acesso do banco, quando aplicável. Solicite o IP efetivo, o host e a porta de destino e as duas contas de serviço separadas de Auth e PostgREST. Valide a conexão com TLS a partir do servidor antes da virada. A consulta oficial do CNES também precisa de saída HTTPS para o CNESNet/DATASUS.

## Ambiente de Treinamento na Vercel

O Supabase gerencia as contas de treinamento. O mesmo commit é compilado com `--treinamento` na Vercel. Configure um projeto Supabase dedicado com migrações, Edge Functions, contas de teste e dados fictícios. Aplique as migrações de acordo com o [guia de publicação](PUBLICACAO.md).

- Configure `SGFS_TRAINING_SUPABASE_URL` com o endereço HTTPS do projeto dedicado e `SGFS_TRAINING_PUBLIC_KEY` com sua chave publicável. A função Python lê a mesma URL para validar as sessões e serve uma amostra fictícia do CNES.
- Cadastre as URLs de recuperação na configuração do Supabase Auth e na configuração de recuperação das funções. Use e-mails controlados para treinamento.
- As gravações permanecem na base de treinamento. Use somente dados fictícios. O projeto não replica dados nem envia gravações para a Prefeitura.
- Sem um projeto dedicado configurado, a publicação mostra o aviso de treinamento e informa a indisponibilidade da conexão.

## Escolha manual do ambiente

O controle no rodapé abre a raiz do destino em outra origem, sem transportar dados do formulário nem credenciais. Selecionar **Produção** pausa a troca automática naquela visita, inclusive se o ambiente oficial estiver indisponível. Abra a URL oficial sem o fragmento `#sgfs-producao` em uma nova visita para voltar à troca automática.

Na Vercel, `SGFS_PRODUCTION_SITE_URL` permite ajustar o endereço da opção **Produção**. O padrão é `http://tecnologia/SGF/`. No servidor municipal, `SGFS_TRAINING_SITE_URL` configura o destino da opção **Treinamento** e habilita a contingência.

## Contingência e retorno

Configure `SGFS_TRAINING_SITE_URL=https://sgfsbetim.vercel.app/` no gateway municipal depois de validar login, calendário, gravação fictícia e API CNES no ambiente de treinamento. A página oficial consulta `saude` no gateway e verifica a disponibilidade da publicação de treinamento antes de navegar para ela. A troca abre outro endereço, com sessão própria. Oriente os usuários a voltarem pelo endereço oficial quando o serviço retornar.

Se a página oficial já estiver carregada, a verificação também detecta perda do gateway. Para novos acessos durante a queda do gateway, configure no proxy municipal uma página de erro com link para o treinamento. Uma queda completa da internet impede o acesso ao Supabase. Se a rede local e o PostgreSQL da DAPS permanecerem disponíveis, o SGFS oficial continua operando pela rede local. Integrações externas, como a consulta oficial ao DATASUS, dependem da conectividade de saída.

Na homologação, simule indisponibilidade usando uma instalação isolada. Confirme que o navegador abre o treinamento sem transportar dados ou a sessão oficial e que o retorno ao endereço municipal volta a usar o banco da DAPS.
