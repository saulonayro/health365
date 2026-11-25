# Diário de bordo — Health365

Consolidado em **19/11/2026**, a pedido do autor. Não foi localizado um diário anterior nas pastas pesquisadas do projeto; este arquivo reúne as novas entradas, sem reconstruir reuniões, horas trabalhadas ou registros históricos não fornecidos. Os documentos de outubro permanecem preservados separadamente.

## 19/11/2026 — auditoria técnica e escopo geral da Prisma

### Trabalho realizado

- Ampliado no código local o modo de conversa da Prisma para temas gerais, incluindo cultura, estudos, ciência, tecnologia, programação, matemática, idiomas, escrita e planejamento. A mudança não inclui pesquisa na web, acesso a arquivos, execução de código ou fine-tuning do modelo.
- Preservados o consentimento por pergunta, limites de uso e salvaguardas de saúde, privacidade e recomendações financeiras individualizadas.
- Atualizados os testes de instalação da landing para refletir a remoção já solicitada do botão redundante e o uso dos quatro atalhos por plataforma.
- Revisado por leitura somente o projeto Supabase `qvlrehdgsdlpgjyhllbc`: produção `Health365`, estado `ACTIVE_HEALTHY`; `prisma-test` versão 14 ativa com JWT obrigatório. O código hospedado ainda contém a regra antiga que rejeita tarefas técnicas.

### Verificação local

`node scripts/verify-ci.mjs` terminou com sucesso: smoke test de 25 páginas; 694 testes de unidade/contrato; 16 suítes SQL locais; builds mobile e Cloudflare; integridade dos pacotes web e Android. O roteiro usou PostgreSQL 18 descartável para os cenários SQL e dados sintéticos. `pnpm audit --audit-level=moderate` não encontrou vulnerabilidades conhecidas no momento da consulta.

A primeira tentativa via `pnpm verify:ci` foi bloqueada por `EPERM` ao criar um symlink do workspace no cache. O mesmo roteiro foi executado diretamente por Node com permissões temporárias para os testes locais de loopback/symlink e concluiu com código de saída zero. Nenhuma chamada real à Groq, teste com conta real, instalação em telefone ou publicação foi feita.

### Achados e decisão de release

- A função hospedada não foi atualizada. O usuário pediu revisar o destino antes de publicar; o projeto Health365 e a função usada foram identificados, mas não houve confirmação final para sobrescrever a versão 14.
- O relatório Supabase apresenta a proteção de senha vazada desativada (aviso de segurança), quatro alertas informativos de RLS sem políticas em tabelas sem privilégio `anon`/`authenticated`, sete índices sem uso observado e nenhum aviso de saúde. Nenhum SQL ou configuração remota foi alterado.
- A janela consultada dos logs mostrou somente PgBouncer/Postgres, sem eventos de Edge Function que permitissem validar erros recentes da Prisma.
- O README da função registra vencimento da credencial Groq em 04/11/2026. A credencial presente no ambiente local retornou HTTP 401 no endpoint oficial de modelos da Groq; seu valor não foi exibido. Isso não determina a validade da cópia remota no cofre Supabase, ainda não verificada.
- O destino Cloudflare oficial para apresentação aos professores ainda precisa ser confirmado; a documentação versionada identifica apenas a URL de homologação.
- A branch é `main` e a pasta já estava com várias alterações locais de interface, autenticação e Prisma. As alterações continuam sem commit; não foi feito push.
- Na retomada, 103 testes focados de sono, atividade/GPS, smartwatch e cronômetro passaram; a suíte SQL de automação passou cinco verificações em PostgreSQL descartável. A prévia local isolada não abriu no navegador integrado (`ERR_CONNECTION_TIMED_OUT`) e `adb` não foi encontrado no caminho padrão, então inspeção visual e teste em aparelho físico continuam pendentes.

### Estado para o artigo e conclusão

Foi criado [um complemento com evidências, achados, texto-base e pendências para o artigo](CONTEXTO-ARTIGO-2026-11-19.md). Ele deixa explícito que o escopo ampliado da Prisma está apenas local e não disponível no backend hospedado. O resumo expandido Word continua com conteúdo histórico de setembro; não foi alterado porque o ambiente de documentos não disponibilizou LibreOffice ou outro renderizador compatível para revisar todas as páginas após a edição.

**A parte técnica ainda não deve ser declarada encerrada nem a nova versão chamada de oficial.** Próximos bloqueios: confirmar validade da chave Groq, autorização explícita para publicar a função correta em `qvlrehdgsdlpgjyhllbc`, teste real controlado pós-publicação, decidir domínio Cloudflare, avaliar proteção contra senhas vazadas e organizar as alterações não commitadas. A aprovação de testes automatizados locais não equivale a homologação de produção, estudo com usuários ou validação clínica.

## 16/11/2026 — mascote e restauração de sequência (local)

Ampliação posterior: expressões triste no gelo e comemorando em chamas, seguidas de animação solicitada com referência ao GIF enviado pelo autor. Cena 2D própria: gelo racha, o mascote completo salta, corre no lugar com membros articulados e passa a exalar chamas. A camada corporal sem membros é só um componente da montagem; o resultado inclui duas mãos enluvadas, pernas e tênis. Só dispara após recibo novo confirmado, dura aproximadamente 4,85s e pode ser fechada imediatamente; movimento reduzido usa arte completa estática. Timer, mídia oculta, conta trocada e erro de imagem recebem cancelamento/fallback. Nenhum consumo adicional ou dado clínico é criado.

Verificação da ampliação: 632 testes de unidade/contrato e oito suítes SQL locais aprovadas; captura das fases reais no navegador, 16 combinações de tamanho/tema/escala para a confirmação e builds/integridade web/Android. Foram corrigidos um braço escondido pela camada corporal e a sobreposição dos tênis na pose final. A matriz foi retomada em lotes menores após timeout do controlador. Os 80 alertas estáticos anteriores permaneceram, sem novos; lint `designmd` indisponível. Não houve publicação, novo APK ou teste em telefone físico. A prévia de reprodução usa dados fictícios, sem acesso ao Supabase real.

O autor definiu que cada restauração cobre só um dia perdido, com três usos gratuitos por mês, sem compra de extras. O mascote descongela tanto após restaurar quanto no primeiro dia de uma nova sequência. Foram criadas artes transparentes do coração corredor com luvas brancas, pronto, com aura de chama e no gelo. A identidade Health365/Prisma e o protótipo da Comunidade permaneceram separados.

Implementado o livro privado de restaurações, controle por conta/mês, proteção contra repetição e concorrência, exportação pessoal e confirmação explícita no painel da sequência. A ponte preserva continuidade sem fabricar métricas ou metas cumpridas. Uma data protegida recebe R no calendário. A janela local cobre ontem, desde que a sequência vá até anteontem. Erros, timeout, troca de conta e servidor incompatível não produzem saldo ou sucesso fictícios.

Verificação: 629 testes de unidade/contrato e 15 suítes SQL/backup/restore locais, incluindo nove grupos novos; matriz de 16 combinações de viewport/tema/escala no navegador. Correções encontradas e revalidadas: foco após confirmar, confirmação centralizada, reflow com texto ampliado e sincronização do CSS final no pacote Android. A auditoria estática manteve 80 alertas existentes; não foi declarada limpa. Roteiro, limites e evidências em [Sequência e mascote](../SEQUENCIA-E-MASCOTE.md).

Não houve publicação online, migração de produção, commit, push, cobrança ou postagem social. Os pacotes locais foram preparados; o APK 1.12.1 já entregue não foi substituído. Próxima etapa: liberação coordenada e autorizada do backend compatível e nova versão do app, seguida de teste em telefone. A estética global da Comunidade continua condicionada à aprovação do protótipo.

## 14/11/2026 — configurações, conquistas e APK de teste

### Objetivo

Preparar uma versão Android para avaliação no celular, registrar telas para o artigo e documentar as melhorias recentes do Health365.

### Atividades e decisões

- Consolidação da navegação de configurações com agrupamento, busca local e adaptação a computador/celular, preservando a identidade visual e os formulários existentes.
- Preparação local da Comunidade: mural, respostas, apoio, denúncias, revisão de publicações e compartilhamento voluntário da própria sequência. O mural não foi publicado; a permissão de moderador não foi concedida no serviço real nesta entrega.
- Editor de imagens de conquistas em PNG 1080 × 1920, com três estilos, mensagem limitada, apelido opcional desligado por padrão e sequência somente após consulta autenticada da própria conta.
- Separação da geração de imagens pessoais da API ainda não publicada do mural, reutilizando a regra existente da sequência versão 2.
- Inclusão de compartilhamento pelo menu genérico do Android via Capacitor Filesystem/Share, cache exclusivo e FileProvider não exportado. O botão de download do navegador fica oculto no APK; não foi implementado salvamento direto na galeria.
- Geração do **APK 1.12, código 13**, com assinatura debug, para testes — não uma versão de loja. APKs anteriores foram preservados.
- Captura de oito imagens reais da interface em ambiente isolado, com dados fictícios e identificação de teste. Foram registradas configurações, mural de demonstração, editor, versão móvel e estado de mural em preparação.
- A pedido do autor, **compartilhamento e redirecionamento direto para Stories do Instagram, Status do WhatsApp e outras plataformas** foram definidos como plano futuro e próxima etapa. O menu genérico não garante a disponibilidade desses destinos e não comprova postagem.

### Evidências e limitações do dia

A compilação `:app:assembleDebug` concluiu. A assinatura do APK foi conferida. A suíte local registrou 621 testes aprovados antes da última adição; foi acrescentada uma verificação da interface Android com o mural desativado, cuja execução final foi reconferida na retomada de 15/11. A primeira execução isolada havia encontrado uma restrição do ambiente ao criar link temporário; a repetição com a permissão necessária passou, sem relaxar a verificação.

O lote responsivo salvo cobriu 16 combinações do mural desativado: 390/1280 pixels, temas claro/noturno e escalas 100/125/150/200%, sem transbordamento horizontal. O editor com sequência fictícia também abriu com o mural desligado. Isso não equivale a homologação completa de todas as páginas ou de leitores de tela.

Não havia telefone conectado para conferir instalação, menu Android ou postagem em aplicativos externos. Não foram feitas publicações sociais, implantação web, alterações de dados reais ou nova tentativa de migração bloqueada. A atividade foi interrompida a pedido do autor; o contexto do artigo e o diário ficaram para a retomada.

## 15/11/2026 — retomada, conferência e documentação

### Entregas

- Conferência da presença e integridade do APK 1.12 e das oito capturas.
- Redação de [contexto atualizado para o artigo](CONTEXTO-ARTIGO-2026-11-15.md), com síntese das novidades, texto-base, metodologia, limites e separação entre implementação local e publicação.
- Organização das [legendas das figuras](figuras/2026-11-14/LEGENDAS.md), fonte sugerida, condições de captura e seleção recomendada para o artigo.
- Criação deste diário consolidado e atualização do índice de materiais acadêmicos, sem substituir o histórico de outubro.

### Verificação executada na retomada

| Comando/verificação | Resultado | Limite da evidência |
| --- | --- | --- |
| `node --test tests/*.test.mjs` | **622 testes aprovados; zero falhas, cancelamentos ou testes ignorados.** | Suítes locais; não comprovam integrações sociais ou sensores físicos. |
| `node tests/smoke.mjs` | Aprovado: 25 páginas e 25 arquivos essenciais; sintaxe, IDs, scripts, configuração e manifesto. | Conferência automatizada, não teste humano de todas as funções. |
| `node tests/integrity.mjs` | Aprovado: 363 arquivos públicos em `dist` e 363 na cópia Android; 25 HTMLs e 34 CSSs conferidos. | Integridade do pacote público, não auditoria exaustiva de segurança. |
| `apksigner verify --verbose` | Assinatura verificada, esquema v2, um signatário. | Assinatura de desenvolvimento; não publicação em loja. |
| `aapt dump badging` | `com.health365.app`, versão 1.12, código 13; Android mínimo API 24, alvo API 36. | Metadados do APK, não instalação em aparelho. |
| SHA-256 do APK | `107002b1019d57fa001242ca3d5a6d027aa9d698f7bc136356462e01b90c642e` | Identifica o arquivo entregue; não é certificado de segurança. |

As capturas e a matriz responsiva são evidências de 14/11, preservadas, e não foram recapturadas nesta retomada. O build do APK também é de 14/11; não foi necessário recompilar para concluir apenas a documentação. A consulta de dependências de 14/11 registrou três avisos moderados e nenhum alto/crítico; não significa ausência total de vulnerabilidades nem nova auditoria em 15/11.

### Pendências e próxima sessão

1. **Homologação imediata:** instalar o APK no telefone e testar abertura, autenticação, geração de imagem, sequência da própria conta, cancelamento e retorno do menu de compartilhamento. Registrar aparelho, Android, destino e resultado real; não confundir retorno do menu com publicação.
2. **Próxima etapa de implementação:** verificar e integrar, quando oficialmente suportado, o envio/redirecionamento específico para Stories do Instagram, Status do WhatsApp e outras plataformas, com alternativas e confirmação do usuário.
3. **Liberação do mural:** preparar implantação coordenada e autorizada, papéis, exportação de dados, moderação e regras de participação de menores antes de ativar publicações públicas.
4. **Privacidade e operação:** finalizar identificação dos responsáveis, termos e política pública; validar as camadas de conta/sessões/fotos privadas ainda pendentes. Não prometer proteção total, conformidade certificada ou apagamento de cópias externas.

Nenhum commit, push, publicação online, migração de produção, concessão de acesso ou postagem em rede social faz parte desta retomada.
