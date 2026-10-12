# APK 1.8 — Prisma e calorias

Gerado em 12/10/2026 para testes no telefone. Não houve commit, push, publicação de backend, mudança no Supabase nem instalação em aparelho nesta etapa. As alterações pendentes foram preservadas.

## Artefato

- Arquivo: `exports/health365-1.8-prisma-calorias-debug.apk`.
- Pacote: `com.health365.app`; versionName `1.8`; versionCode `9`.
- Android mínimo API 24/Android 7; target SDK 36.
- Tamanho: 8.958.967 bytes.
- SHA-256: `C34722C94A7B5992F99742A61EA789314DC85F0B0FCB98AA14DBBC024542DBD0`.
- Assinatura debug v2 válida. Certificado igual ao APK 1.7: a versão permite atualização sobre esse APK sem exigir desinstalação. A atualização efetiva ainda precisa ser testada no telefone.

## Conteúdo e limites

Inclui o chat React da Prisma, o cliente do backend HTTPS existente do Health365, ferramentas de estimativa no chat, catálogo de 68 preparações USDA e a página de registro de calorias com revisão, confirmação, edição e remoção recuperável. A correção de conversa livre está no backend publicado anteriormente, não em uma chave privada embutida no APK.

O prato é calculado com alimento, preparo e gramas informados e conferidos pelo usuário. A estimativa não é prescrição; macros são detalhes educativos e somente kcal segue ao rascunho de registro. Fotos e vídeos ainda não são aceitos. Os consumidores legados do percentual de alimentação saudável não foram migrados integralmente para kcal nesta geração.

O chat generativo e a persistência remota exigem internet, sessão válida e serviços disponíveis. A escrita de calorias no Supabase pelo aplicativo real continua pendente de homologação em conta de testes; esta compilação não criou refeições nem enviou mensagens à Groq.

## Verificações frescas

| Comando/verificação | Resultado |
| --- | --- |
| `node tests/smoke.mjs` | 20 páginas e 25 arquivos essenciais aprovados |
| `node --test tests/*.test.mjs` | 288 aprovados; zero falhas |
| `node scripts/build-mobile.mjs` | Bundles e pacote web gerados |
| CLI Capacitor local: `sync android` | Três plugins sincronizados |
| `node tests/integrity.mjs` | 20 HTMLs, 22 CSSs, 113 arquivos idênticos em fonte/dist/Android |
| Gradle `:app:assembleDebug --offline --console=plain` | BUILD SUCCESSFUL |
| `apksigner verify --verbose --print-certs` | Assinatura v2 válida e certificado igual à versão 1.7 |
| `aapt dump badging` | Pacote, versão e SDKs conferidos no APK final |
| Inspeção ZIP do APK | 115 assets públicos comparados byte a byte com assets Android; páginas Prisma/Alimentação e módulos de nutrição/calorias presentes; nenhum backend, .env, SQL ou testes |
| `git diff --check` | Sem erros de whitespace |

O pnpm foi impedido por EPERM/realpath no sandbox; os comandos equivalentes de teste foram executados diretamente com Node, com autorização de execução fora dessa restrição. Nenhuma dependência foi instalada. Gradle registrou avisos de flatDir e uma declaração de remoção de provider Facebook ausente; a compilação não falhou.

Os testes usam colaboradores simulados para fluxos externos. Não comprovam toda resposta real de IA, instalação Android ou gravação real de refeições.

## Roteiro de teste no telefone

1. Instalar como atualização, entrar e confirmar versão 1.8.
2. Na Prisma, enviar conversa casual, por exemplo “Finalmente entreguei meu TCC!”, e uma dúvida educativa. Conferir autorização de envio, resposta, fonte quando pertinente e recuperação em falha.
3. Abrir Alimentação pelo Início/menu Mais e usar Estimar com a Prisma; também testar “Estimar as calorias do meu prato” no chat.
4. Escolher arroz cozido e 100 g: prévia esperada de 130 kcal. Acrescentar outro alimento e conferir a soma e fontes. Cancelar não deve registrar nada.
5. Usar Revisar e registrar calorias; conferir o formulário e confirmar em conta de testes. Verificar total após reabrir, editar, remover e restaurar sem duplicar.
6. Testar claro/noturno, texto ampliado, teclado, rolagem e Voltar. Enviar captura e passos de qualquer erro; evitar desinstalar antes de preservar dados locais necessários.

Não foi criado APK release para distribuição pública. Este é um candidato debug para homologação mobile.
