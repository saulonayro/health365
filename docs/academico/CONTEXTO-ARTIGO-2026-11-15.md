# Health365 — contexto atualizado para o artigo

Data de consolidação: **15 de novembro de 2026**. Complementa o [contexto de 12/10/2026](CONTEXTO-ARTIGO-2026-10-12.md), que permanece preservado como registro histórico. Este documento é material de apoio à redação, não o artigo final, um parecer jurídico ou comprovação de eficácia em saúde.

## 1. Síntese do projeto

O Health365 é um projeto educacional de acompanhamento de hábitos relacionados a sono, atividade física, hidratação e alimentação. Reúne registros da rotina, histórico, relatórios, lembretes, recursos de acessibilidade e a assistente educativa Prisma. A base web é compartilhada com o aplicativo Android por meio do Capacitor. A maior parte do produto usa HTML, CSS e JavaScript; a conversa da Prisma utiliza React.

A intenção é tornar o acompanhamento cotidiano mais compreensível e reduzir a repetição de preenchimentos. Isso é um objetivo de desenvolvimento, não um resultado de pesquisa já demonstrado. Não há, neste material, estudo com participantes, medida de adesão, validação clínica ou comprovação de melhoria da saúde. Temporizadores de sono e exercício registram intervalos iniciados pelo usuário; não detectam biologicamente o sono nem substituem avaliação profissional.

## 2. O que foi acrescentado e aperfeiçoado

### Organização e acessibilidade da interface

As configurações passaram a usar uma navegação compartilhada, organizada por intenções: conta, experiência, privacidade e ajuda. A inspiração em interfaces conhecidas foi aplicada ao agrupamento e à localização das opções, mantendo a identidade do Health365. No computador, a navegação ocupa uma coluna lateral; no celular, torna-se uma área expansível. A busca filtra os destinos e permite limpar o termo sem substituir os formulários existentes.

O sistema mantém os temas claro e noturno, quatro proporções de texto — 100%, 125%, 150% e 200% — e a opção de reduzir animações. A marca Health365 permanece compartilhada entre páginas e carregamento. A Prisma utiliza um símbolo próprio bidimensional. Ajustes de alinhamento, navegação, cartões e transições fazem parte da evolução da interface; não devem ser descritos como certificação completa de acessibilidade.

### Sequência e motivação

A regra atual da sequência considera atingir pelo menos 70% de **duas entre três metas: sono, exercício e água**. Alimentação não entra nesse cálculo. A sequência é calculada a partir dos registros da conta, não de um número escolhido na interface. As faixas visuais da chama são: laranja de 1 a 9 dias, vermelho de 10 a 29, vermelho intenso de 30 a 49, rosa de 50 a 99 e azul a partir de 100.

As conquistas são apresentadas como incentivo pessoal, sem ranking de saúde ou comparação clínica. Ausência de registro não comprova ausência de um hábito. Calorias também não são uma medida completa da qualidade da alimentação.

### Comunidade — implementação local, ainda não publicada

Foi preparada uma área com mural, respostas, apoio a publicações, denúncias e fila de moderação. O desenho previsto permite leitura por visitantes e exige autenticação para interagir. O usuário escolhe um apelido público e revisa o conteúdo antes de enviar. Publicações e respostas aguardam aprovação; o perfil privado, os contatos, a foto e as métricas não são projetados automaticamente no mural.

O autor pode optar por incluir um retrato da própria sequência. Esse retrato não equivale a uma medição clínica. Não foram implementados mensagens privadas, seguidores, ranking ou publicação automática de registros de saúde.

**O mural das figuras é uma demonstração isolada, não uma comunidade em produção.** A implantação do backend, a atribuição efetiva da moderação e a ativação pública continuam pendentes. Também é necessário finalizar as regras de participação, atendimento a denúncias, retenção, exportação de dados dessa área e o procedimento adequado para estudantes menores. Não tratar um checkbox como comprovação de autorização parental.

### Imagens personalizadas de conquistas

O editor cria localmente uma imagem PNG vertical de 1080 × 1920 pixels, proporção 9:16. Oferece três estilos — chama, claro e noturno —, mensagem de até 160 caracteres, apelido opcional e inclusão voluntária da sequência confirmada. A prévia permite conferir o resultado antes de compartilhar. O conteúdo não é enviado automaticamente para a IA, para um armazenamento remoto ou para uma rede social.

No navegador compatível, o arquivo pode ser entregue ao compartilhamento do sistema; sem esse suporte, há download do PNG. No Android, o APK 1.12 inclui uma ponte nativa para abrir o menu de compartilhamento com o arquivo gerado. A imagem é preparada em uma pasta exclusiva do cache, com FileProvider não exportado e permissão temporária de leitura para o destinatário escolhido. Salvar diretamente na galeria não foi implementado. O retorno do menu não comprova publicação.

A criação de imagens pessoais foi separada da nova API do mural. Para incluir dias, utiliza a consulta autenticada da sequência já existente e exige sua regra versão 2. Assim, o mural indisponível não impede a geração de uma imagem com mensagem própria. Um teste local com sequência fictícia não comprova a leitura de uma conta real no telefone.

### Prisma e demais módulos

A Prisma combina conversa educativa, orientações de uso e ferramentas revisáveis. Houve ampliação de regras de conversa cotidiana e vocabulário de receitas/preparações; isso não deve ser chamado de treinamento ou fine-tuning de um modelo próprio. Estimativas alimentares e registros precisam conservar revisão, identificação das limitações e confirmação do usuário, sem prescrição médica ou gravação livre pelo modelo.

Também há interfaces e contratos locais para segurança da conta, dispositivos conectados e integração Wear OS. São funcionalidades com camadas diferentes de evidência: a existência da interface ou de testes isolados não prova implantação do backend. O piloto de relógio não oferece compatibilidade universal, detecção clínica ou validação de BPM em dispositivo físico. Os limites específicos estão nos guias operacionais mantidos do projeto.

## 3. Estado de entrega e limites

| Área | Estado que pode ser afirmado |
| --- | --- |
| APK Android 1.12 | Gerado para testes; assinatura debug conferida. Instalação e compartilhamento em telefone continuam a homologar. |
| Configurações e editor de conquistas | Implementados na base local e incluídos no APK; capturas reais da interface com dados de demonstração. |
| Mural, respostas e moderação | Preparados e testados localmente; não ativados no serviço online nesta entrega. |
| Redirecionamento direto para Stories/Status | Plano futuro e próxima etapa solicitada pelo autor; não entregue como integração específica. |
| Conta, sessões e fotos privadas | Contratos e interfaces não equivalem à publicação coordenada. Não afirmar proteção integral ou privacidade de fotos já concluída. |
| Termos e participação de menores | Minuta e decisões pendentes com os responsáveis; não apresentar como contrato vigente ou conformidade jurídica certificada. |

Esta entrega não publica o site, não aplica migrações no banco, não concede moderação, não encerra sessões reais e não publica stories. O APK não incorpora os dados fictícios usados nas figuras.

## 4. Metodologia de desenvolvimento e verificação

A implementação foi realizada de forma incremental, preservando os módulos existentes e acrescentando testes nos limites de identidade, entrada, arquivo e compartilhamento. Foram usados testes automatizados locais, conferência de integridade dos arquivos públicos, compilação Android e observação da interface no navegador.

As figuras foram capturadas da aplicação renderizada em servidor de testes isolado. A comunicação com serviços reais foi bloqueada e substituída por dados fictícios. Os nomes, mensagens, apoios e sete dias de sequência das imagens são exemplos, não dados de participantes nem indicadores de uso. Não são mockups gerados por IA.

Em 14/11, o registro responsivo deste lote cobriu o estado de mural desativado em 16 combinações: larguras de 390 e 1280 pixels, temas claro e noturno e quatro escalas de texto. Não houve transbordamento horizontal nessa matriz. Também foi exercitada a abertura do editor e a inclusão da sequência de demonstração com o mural desligado. Esse recorte não equivale a testar todas as páginas, navegadores, leitores de tela ou aparelhos. A conferência automatizada retomada em 15/11 está registrada no diário de bordo.

## 5. Texto-base adaptável ao artigo

> Durante a evolução do Health365, foram aperfeiçoados os mecanismos de organização da interface e preparados recursos de interação e compartilhamento voluntário de conquistas. As configurações passaram a adotar navegação agrupada, busca local e adaptação entre computador e celular, preservando preferências de tema e tamanho dos textos. Também foi implementado um editor de imagens verticais, geradas no próprio dispositivo, no qual o usuário pode revisar uma mensagem, escolher um estilo e incluir opcionalmente sua sequência de hábitos. A versão Android de teste integra o menu de compartilhamento do sistema, sem realizar publicação automática. A área de comunidade foi estruturada com revisão de conteúdo e separação entre perfil privado e apelido público, mas sua ativação online permanece condicionada à implantação e à definição das regras operacionais de participação. As verificações realizadas demonstram resultados de desenvolvimento de software em ambiente controlado, não efeitos clínicos ou comportamentais sobre os usuários.

Adapte o tempo verbal à versão efetivamente utilizada na apresentação. Para resultados, relatar desenvolvimento, testes e limitações; não inventar entrevistas, amostra, percentuais de satisfação, tempo de uso ou aprovação da banca.

## 6. Próxima etapa: integração direta com redes sociais

**Prioridade futura definida pelo autor:** permitir compartilhamento e redirecionamento direto para Stories do Instagram, Status do WhatsApp e outras plataformas.

O fluxo atual usa o menu genérico de compartilhamento do sistema. A etapa seguinte deverá verificar o suporte oficial e as restrições de cada destino, disponibilidade do aplicativo, permissões mínimas e alternativas quando a opção desejada não existir. Deverá ser testada em telefone real, incluindo cancelamento, retorno ao Health365, conteúdo enviado e ausência de publicação automática. Não prometer que toda plataforma permite direcionar uma imagem diretamente à área de stories/status.

Antes de ativar o mural público, as pendências operacionais e de participação de menores continuam sendo pré-requisitos próprios, independentes dessa integração de arquivos.

## 7. Figuras e documentos de apoio

- [Legendas e orientações das oito figuras](figuras/2026-11-14/LEGENDAS.md).
- [Diário de bordo consolidado](DIARIO-DE-BORDO.md).
- [Contrato de liberação da Comunidade](../COMUNIDADE.md).
- [Controles da conta e pendências de implantação](../CONTROLES-DA-CONTA.md).
- [Limites da integração Wear OS](../WEAR-OS-INTEGRACAO.md).

Referências técnicas para a implementação de compartilhamento: [Capacitor Share](https://capacitorjs.com/docs/apis/share), [Capacitor Filesystem](https://capacitorjs.com/docs/apis/filesystem) e [Android — configuração do compartilhamento seguro de arquivos](https://developer.android.com/training/secure-file-sharing/setup-sharing). São referências de implementação, não evidências de eficácia em saúde.
