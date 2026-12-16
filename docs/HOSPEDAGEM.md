# Hospedagem do SGFS

## Ambiente oficial na Prefeitura

O pacote do GitHub contém a interface e os serviços. No servidor da Prefeitura, o gateway Node.js serve o mesmo projeto, encaminha Auth, PostgREST, funções e CNES e conecta os serviços ao PostgreSQL da DAPS. Siga o [guia de implantação](../local/IMPLANTACAO.md).

O ZIP estático usado como página de espera contém HTML, CSS e logotipo. Para ativar o sistema, instale o gateway com o endereço institucional em `SGFS_SITE_URL` e encaminhe esse mesmo caminho no proxy da Prefeitura. Preserve a barra final e o cabeçalho de host. A interface usa URLs relativas para CSS, JavaScript e API.

A TI precisa autorizar o IP de origem do servidor do SGFS no firewall do PostgreSQL e no controle de acesso do banco, quando aplicável. Solicite o IP efetivo, o host e a porta de destino e as duas contas de serviço separadas de Auth e PostgREST. Valide a conexão com TLS a partir do servidor antes da virada. A consulta oficial do CNES também precisa de saída HTTPS para o CNESNet/DATASUS.

## Ambiente de Treinamento na Vercel

O Supabase gerencia as contas de treinamento. O HTML, o CSS e os scripts da interface são idênticos nos dois destinos. Na Vercel, `--treinamento` gera somente uma configuração de conexão diferente em `assets/sgfs-config.js`. Use o projeto Supabase GeraFerias para o treinamento, com as migrações e funções do SGFS. Use contas de teste e dados fictícios nos novos ensaios. Aplique as migrações de acordo com o [guia de publicação](PUBLICACAO.md).

- Configure `SGFS_TRAINING_SUPABASE_URL` com o endereço HTTPS do projeto de treinamento e `SGFS_TRAINING_PUBLIC_KEY` com sua chave publicável. A função Python lê a mesma URL para validar as sessões e consulta o CNES público do DATASUS. A consulta exige perfil de administrador e não grava cadastros. A Vercel usa apenas a autenticação de Treinamento. No servidor municipal, /api/cnes usa a autenticação de Produção e /api/cnes-treinamento usa a de Treinamento. A coleta requer acesso HTTPS a cnes2.datasus.gov.br.
- Cadastre as URLs de recuperação na configuração do Supabase Auth e na configuração de recuperação das funções. Use e-mails controlados para treinamento.
- As gravações permanecem na base de treinamento. Use somente dados fictícios. O projeto não replica dados nem envia gravações para a Prefeitura.
- Sem um projeto de treinamento configurado, a publicação mostra o aviso de treinamento e informa a indisponibilidade da conexão.

## Escolha manual e contingência

O seletor no cabeçalho alterna o backend dentro do endereço municipal. Em **Treinamento**, o Supabase configurado para treinamento fornece autenticação, banco e funções. A rota de CNES de treinamento valida a sessão no mesmo Supabase e fornece dados fictícios. Em **Produção**, o gateway e o PostgreSQL da DAPS atendem o sistema oficial. As sessões e os registros são independentes.

Configure no gateway municipal `SGFS_TRAINING_SUPABASE_URL` e `SGFS_TRAINING_PUBLIC_KEY` com os mesmos valores da Vercel. O navegador e o gateway precisam de saída HTTPS ao projeto de treinamento. Links de recuperação de contas de treinamento abrem a publicação na Vercel.

As publicações externas compiladas com `--treinamento` iniciam em Treinamento. Selecionar **Produção** abre `http://tecnologia/SGF/`. Configure `SGFS_PRODUCTION_SITE_URL` para ajustar esse destino.

Se a página municipal está aberta, duas falhas na verificação do gateway e uma resposta válida do Supabase levam o SGFS a Treinamento no próprio endereço municipal. Selecionar Produção pausa a troca automática na visita atual. Se o gateway inteiro cair, configure no proxy municipal uma página de erro com link explícito para o treinamento externo. Sem internet, o Supabase fica indisponível.

Na homologação, confirme que a troca mantém o domínio municipal e que gravações fictícias e sessões de treinamento permanecem no Supabase.

## Vercel e publicação por cópia de arquivos

Use `node scripts/build-static.mjs --treinamento` com os mesmos valores públicos
de `SGFS_TRAINING_SUPABASE_URL`, `SGFS_TRAINING_PUBLIC_KEY` e, se configurado,
`SGFS_PRODUCTION_SITE_URL`. A Vercel publica `dist-municipal`. Para o ZIP, copie
essa mesma saída, incluindo index.html, logo.png e assets. O modo legado
`--treinamento-estatico` gera os mesmos arquivos com a configuração preenchida.

O pacote consulta `configuracao` no próprio endereço. Uma resposta válida do
gateway seleciona Produção. Sem gateway, o pacote inicia em Treinamento.
A chave publicável municipal vem do gateway em tempo de execução. No endereço
municipal estático, o CNES de treinamento usa a API HTTPS da Vercel e exige
sessão de administrador. O host oficial precisa constar nas origens CORS
autorizadas dessa API.

No console (F12), filtre por `[SGFS]` para ver o ambiente e o resultado das
consultas ao CNES. Senhas, tokens e registros de funcionários ficam fora do log.

## Painel Admin

Aplique a nova migração do Painel Admin no banco de Treinamento antes de
publicar a interface e valide com uma conta de teste. Quando o gateway municipal
estiver disponível, aplique a mesma migração no DAPS e valide em Produção.
Os avisos, as orientações e o histórico são independentes em cada banco.
