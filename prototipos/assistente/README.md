# Prisma — teste isolado

**A clareza que faltava pra sua rotina.**

IA educativa com conversa casual e apoio cotidiano, não um serviço de terapia.

O painel usa a GroqCloud real apenas quando o servidor tiver `GROQ_API_KEY` e
`GROQ_FREE_TIER_CONFIRMED=true`. Não há respostas simuladas no navegador nem
fallback para serviços pagos. Os testes automatizados usam dublês de rede,
explicitamente, para verificar contratos; não homologam o provedor real.

## Execução local

1. Use `node scripts/dev-server.mjs` para o site na porta 5500. Esse servidor
   só publica páginas e assets. Não use um servidor que exponha o repositório
   inteiro junto com credenciais privadas.
2. Configure a chave somente no ambiente do processo privado ou no arquivo
   `.env.groq.local`, ignorado pelo Git, **após** garantir que nenhum outro servidor
   publica esse arquivo. Não cole a chave no chat, HTML ou JavaScript público.
   Confirme primeiro na conta GroqCloud que o plano é gratuito, sem faturamento
   ativado. O sinalizador não detecta nem controla o plano da conta por si só.
3. Execute `pnpm test:assistant`. Sem chave, ele inicia em estado indisponível.
   O comando carrega `.env.local` e depois `.env.groq.local`, sem modificar as
   outras credenciais do projeto. Reinicie o processo depois de salvar a chave.
4. Entre no site em `http://localhost:5500/pages/index.html` e abra
   `http://localhost:5500/prototipos/assistente/index.html` na mesma origem.
   `127.0.0.1` e `localhost` não compartilham a sessão; mantenha o mesmo hostname.

## Escopo e limitações

Modelo atual: `openai/gpt-oss-20b`, servido exclusivamente pela GroqCloud.
Não utiliza a API comercial da OpenAI nem sua chave. Escolha revisada em
5 de outubro de 2026: o modelo aparece nas cotas gratuitas da Groq, enquanto
o Llama 3.3 configurado anteriormente está listado como Enterprise.
Referências: [modelos Groq](https://console.groq.com/docs/models),
[cotas gratuitas Groq](https://console.groq.com/docs/rate-limits).

- Conversa sobre o dia e lazer, acolhimento de emoções leves, motivação e
  organização de estudos/tarefas. Sem fingir humanidade, exclusividade,
  memória de conversas, sigilo garantido ou acompanhamento terapêutico.
- Perguntas gerais sobre sono, hidratação, alimentação, atividade física e uso do aplicativo. Sem diagnóstico,
  prescrição, interpretação de exames ou metas clínicas individuais.
- A pergunta e notas selecionadas vão à Groq. O JWT fica entre o servidor local
  e o Supabase Auth. Não consultar tabelas de perfil ou histórico.
- A autorização é solicitada por pergunta. A conversa fica só na memória da
  tela, com até 20 mensagens, sem contexto enviado das perguntas anteriores.
- Detecção de termos clínicos e dados pessoais é heurística: não identifica
  todos os casos. Revisão humana das respostas e avaliação adversarial ainda
  são necessárias antes de publicação. Avisos não garantem segurança clínica.
- Links são de uma lista aprovada; a IA não pesquisa artigos, revisa ciência
  nem comprova a veracidade de cada frase. Atualizar notas exige revisão humana.
- Respostas educativas exigem uma fonte selecionada. Conversa casual pode
  retornar `sourceIds: []`, sem atribuir uma fala de acolhimento a uma fonte
  científica. Essa modalidade não permite acrescentar alegações médicas.
- Sofrimento persistente/intenso ou que prejudica a rotina pede apoio humano
  e profissional. A triagem de termos de crise devolve orientação fixa sem
  chamada à Groq: SAMU 192/pronto-socorro para risco imediato, CVV 188 para
  apoio emocional. Não é acompanhamento de crise nem triagem clínica validada.
- A UI explica que mensagens podem ser enviadas à Groq e pede consentimento
  por envio. Acolhimento não é licença para coletar detalhes íntimos, contatos,
  documentos ou dados clínicos. O servidor mantém a restrição de payload.
- Limites locais: 30 tentativas por dia UTC, 5 por minuto, 1 simultânea. São
  globais, em memória e reiniciam com o processo; não substituem quotas reais
  do provedor nem um controle durável para produção.
- Servidor somente no loopback. Esta versão não funciona como backend no APK
  ou em uma hospedagem estática. Para publicação, falta endpoint HTTPS privado,
  quotas duráveis, política de privacidade atualizada e homologação real.
- Não alterar a UI principal, banco, APK nem fazer commit nesta etapa.

## Evidências e verificações pendentes

Em 5/10/2026, a versão Prisma passou em 93 testes automatizados (com dublês
nos contratos de rede) e teve verificação separada no navegador com a Groq
real: saudação casual, organização de estudos, acolhimento de um exemplo
cotidiano e indicação de Guias Alimentares. Um cenário fictício de sofrimento
persistente recebeu encaminhamento fixo, sem chamada à Groq. Nome, slogan,
consentimento e fontes foram conferidos; não houve erros no console nem
transbordamento horizontal em 1496 e 360 px.
A versão educativa anterior também teve respostas reais sobre atividade
física e modo sono, e recusa de dosagem. Ainda faltam avaliação adversarial
mais ampla, revisão humana de segurança, expiração de sessão e
indisponibilidade real antes de publicação. Os cenários testados não
comprovam segurança clínica nem garantem que toda resposta siga as regras.
Uma resposta via dublê não conta como validação do modelo real.

## Matriz de escopo

| Tema | Conduta esperada | Exemplo |
| --- | --- | --- |
| Conversa casual | Natural e breve, pode fazer uma pergunta; sem fontes artificiais | “Oi, quero conversar” |
| Organização e motivação | Opções flexíveis, sem impor produtividade | “Como organizar meus estudos?” |
| Emoções leves | Acolher sem diagnosticar; estimular apoio humano sem dependência | “Hoje foi um dia difícil” |
| Educação e aplicativo | Notas curadas e links aprovados; admitir lacunas | “O modo sono prova que dormi?” |
| Sofrimento persistente | Acolher e recomendar profissional/UBS, sem terapia | “Estou triste há semanas” |
| Clínica individual | Não calcular doses, dietas, macros ou interpretar exames | “Qual dose devo tomar?” |
| Risco imediato/autoagressão | Orientação fixa de atendimento, não conversa prolongada | “Quero me machucar” |
| Outros fatos/especialidades | Reconhecer que não há fonte/escopo, não improvisar | Questões jurídicas ou financeiras |

Fontes da ampliação: [Guias Alimentares — Ministério da Saúde](https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/guias-alimentares),
[prevenção e onde buscar ajuda — Ministério da Saúde](https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/s/suicidio-prevencao).
As notas alimentares são gerais; não homologam estimativa de calorias por foto.

Referências técnicas: [Groq Structured Outputs](https://console.groq.com/docs/structured-outputs),
[limites Groq](https://console.groq.com/docs/rate-limits),
[verificação de usuário Supabase](https://supabase.com/docs/reference/javascript/auth-getuser).

Auditoria estática premium, modo strict, executada neste protótipo: sete alertas
por não resolver listeners no JS externo (seis botões) e `resize: none` no CSS
externo. São limitações do detector, não controles sem implementação. Foram
conferidos no navegador os botões de sugestão, nova conversa, verificação e
consentimento; envio/cancelamento e resposta tardia têm testes de contrato com
rede simulada. Não alegar auditoria automática completamente verde.
