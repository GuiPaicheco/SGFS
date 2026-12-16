# Manual de uso do SGFS

Diretoria IV de Atenção Primária à Saúde · Prefeitura Municipal de Betim.

## Entrar

Na tela inicial, escolha **Entrar no SGFS**, selecione a unidade ou a Administração e informe sua senha. A simulação rápida funciona sem login e não cria registros.

Leia os Termos de Uso e o Aviso de Privacidade quando a tela de aceite aparecer. Se a unidade recebeu uma senha provisória, escolha uma nova senha no primeiro acesso após o provisionamento ou a redefinição.

No acesso RH, identifique o operador autorizado. As abas operacionais aparecem após a identificação. Se não houver profissionais autorizados, a Administração precisa incorporar o cadastro e conceder a autorização. Não compartilhe senhas em chamados ou issues.

## Administração

1. Abra **Cadastro das unidades** e escolha **Acessar CNES**.
2. Consulte os dados do estabelecimento. Use **Atualizar CNES** para buscar a fonte.
3. Confira as inclusões e alterações, tomando uma decisão para cada diferença antes de salvar.
4. Autorize os profissionais que poderão se identificar como operadores do RH.
5. Cadastre os feriados/pontos facultativos com a abrangência aplicável.
6. Consulte o calendário escolhendo unidade e período.

Para redefinir uma senha de unidade, abra **Acesso da unidade** e selecione **Resetar senha**. Confirme uma senha provisória e combine a troca com a unidade. A redefinição encerra as sessões existentes daquela conta.

Atualizar o CNES preserva os afastamentos existentes. Um profissional ausente na consulta não é removido automaticamente. Remoção do uso ativo e redefinição de acesso são ações separadas, que exigem atenção e confirmação.

## RH da unidade

Em **Férias e Cadastros**, encontre o profissional em ordem alfabética:

- **Lançar Férias:** informe modalidade, datas e dados conferidos do período aquisitivo, enquadramento e processo.
- **Folga e Afastamento:** selecione dias de folga ou um período contínuo de afastamento. Informe o retorno quando conhecido e a referência administrativa.
- **Cadastrar dayoff:** confirme dia e mês do aniversário conforme o procedimento institucional.

Na ficha do profissional, consulte também o histórico de registros. Confira a prévia e o resultado antes de confirmar um lançamento. Não inclua diagnóstico, laudo ou detalhes de saúde nas observações. Os campos não substituem o processo administrativo.

## Calendário

Escolha mês ou intervalo, consulte e abra filtros adicionais quando necessário. Cargo, equipe e profissionais usam os dados cadastrados da unidade. Use o seletor para ajustar a quantidade de profissionais por página. No modo de lista completa, use **Carregar mais profissionais** quando a opção estiver disponível.

Os critérios de conflito entre pessoas são combinados: mesmo cargo e mesma equipe, por exemplo, restringem a comparação a quem coincidir nos dois critérios. Esses conflitos de equipe são alertas; sobreposição de registros do mesmo vínculo possui validações próprias.

Em **Configurações da tabela**, escolha visualização longitudinal (por funcionário) ou nominal (por afastamento), oculte colunas e ajuste sua ordem. A tabela possui rolagem própria; unidade e período ajudam a identificar a consulta.

Use a legenda para interpretar as marcações. **I** indica início das férias; **F**, dias de férias; **D**, day-off. Exportações PDF e XLSX permitem compartilhar a consulta — verifique os destinatários e os dados incluídos antes do envio.

## Conferir e corrigir

Abra o registro no calendário para conferir histórico e ações disponíveis. Alterações e cancelamentos precisam de justificativa. Consulte o [guia de operações](GUIA_OPERACOES_FINAIS.md) para retornos, afastamentos sem término e recálculos.

O RH deve conferir normas e assentamentos fora do CNES. Dúvidas de acesso vão à Administração; decisões normativas, ao RH competente.

## Preparação de uma base vazia

A Administração precisa incorporar os profissionais, autorizar operadores e cadastrar feriados antes dos lançamentos. A limpeza de 23/10/2026 foi uma ação excepcional autorizada; não é uma rotina do produto.

Exemplos, capturas e treinamentos de fluxos anteriores são históricos e não devem orientar o uso atual.

## Painel Admin

Entre com o perfil Administrador e confirme o ambiente no topo do painel.
A seção Em exibição agora lista os avisos que aparecem no site. Os agendados,
rascunhos e encerrados ficam em grupos separados.

Em Escrever novo aviso, digite o texto ou aplique um modelo pronto. O modelo
preenche só o título e a mensagem, que podem ser editados antes de publicar.
Use Gerenciar meus modelos para criar, editar ou arquivar textos reutilizáveis
do seu acesso. Editar ou arquivar um modelo mantém os avisos já publicados.

Defina início e fim no horário de Brasília ou marque Exibir imediatamente.
Todos os avisos publicados ficam disponíveis antes e depois do login.
Use Retirar aviso para encerrar um aviso no ar. Os avisos restritos antigos
ficam fora da faixa pública e podem ser revisados antes de nova publicação.

Em Status do sistema, use Verificar agora. Verde indica que o serviço respondeu,
vermelho indica que a verificação falhou e cinza indica que o navegador não
conseguiu verificar o serviço. O CNES verifica a resposta da API no ambiente
ativo. O banco da Prefeitura é verificado pelo gateway municipal.

Em Histórico administrativo, filtre por período, ação ou responsável. A
consulta abre em Ações operacionais. Selecione Ciência dos termos ou Todos os
registros para consultar os aceites. Abra Referências de auditoria para ver o
código da ação e os identificadores disponíveis no registro original.

## Escolha do ambiente

Na Prefeitura, use Produção para lançamentos oficiais. Se o serviço estiver indisponível, escolha **Tentar novamente** ou **Continuar em Treinamento**. A faixa amarela identifica o Treinamento. Confira o ambiente antes de confirmar cada lançamento. Os dados de teste ficam separados e não são transferidos.

## Diagnóstico de comunicação

Após uma falha na sua aba, abra **Painel Admin → Status do Sistema** e clique em **Baixar diagnóstico** com o perfil de Administração, antes de atualizar ou fechar a página. Envie o arquivo JSON ao suporte. Ele contém até 150 eventos desta página, com horário UTC, ambiente, serviço, etapa, duração e resultado quando disponíveis. O SGFS não envia o arquivo automaticamente. A exportação exclui URLs, parâmetros, conteúdo das requisições, respostas e dados de identificação.

Treinamento e Produção consultam dados reais do CNES. Confira o ambiente antes de confirmar a importação. A prévia não grava dados. A confirmação atualiza apenas o banco do ambiente em uso. A lista pode ficar em memória por até cinco minutos. Evite compartilhar telas com dados pessoais. O teste de disponibilidade sem sessão espera HTTP 401 e não confirma a comparação ou a gravação. Confira as etapas de consulta, prévia e aplicação separadamente. O retorno 404 em configuração indica ausência da rota municipal naquele endereço.
