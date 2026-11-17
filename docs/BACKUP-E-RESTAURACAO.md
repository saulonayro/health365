# Backup e restauração do Health365

## Escopo e resultado conhecido

Origem exclusiva: `qvlrehdgsdlpgjyhllbc`. O roteiro de restauração **nunca conecta na origem**. Destino de ensaio fixo: `wuffbqivpzzzuykzokvs`, pelo session pooler `aws-1-sa-east-1.pooler.supabase.com`, porta 5432. Não é um mecanismo de restauração em produção.

Em **20/10/2026 às 00:40 UTC** (19/10, 21:40 em Brasília), o backup real criado em 19/10 foi restaurado e aprovado nesse destino: 52 tabelas, contagens iguais, RLS, bloqueio anônimo, acesso ao próprio perfil e isolamento entre contas. O relatório registrou `status: passed_database_scope`, `logicalRestoreVerified: true`, `platformRecoveryVerified: false` e `sourceUnmodified: true`.

O destino agora contém os dados do ensaio. **Não repetir a importação, esvaziar, excluir nem recriar o projeto automaticamente.** A recusa de destino não vazio é uma proteção, não um erro a contornar. Um novo destino exige revisão explícita dos identificadores, host, compatibilidade e autorização operacional; este guia não autoriza essa alteração.

Relatório local: `backups/database/health365-2026-10-19T23-10-48-244Z.h365backup.cloud-restore-test.json`. Backup: mesmo nome sem `.cloud-restore-test.json`. SHA-256 do arquivo criptografado: `51b403b703871ddb8eba2e9b3fb5819988e5942241159f5c8dcbc9b90645d4f7`. Ambos ficam fora do Git e da distribuição pública. O relatório não é enviado à CI.

## Pré-requisitos

- Node/pnpm das versões do projeto; `pnpm install --frozen-lockfile`.
- Windows e ferramentas PostgreSQL 18 em `C:/Program Files/PostgreSQL/18/bin`, incluindo `pg_dump`, `pg_restore`, `psql`, `initdb` e `pg_ctl`.
- Terminal local interativo. Senhas/frase nunca vão em argumentos, chat, `.env`, workflow, histórico de comandos ou relatório.
- Certificado público em `scripts/data/supabase-root-2021.crt`, validado pelo pin e validade no script. TLS `verify-full` obrigatório nas conexões remotas. TLS desativado aparece **somente** nas fixtures descartáveis em loopback.

## Criar uma cópia nova (somente leitura da origem)

```sh
node scripts/database-backup.mjs --backup
```

Digite a senha PostgreSQL da origem e crie/confirme uma frase de backup separada, com pelo menos 20 caracteres. Guarde-a em gerenciador de senhas: sem ela não há recuperação. O arquivo é AES-256-GCM com scrypt; dump aberto somente em memória, limitado a 128 MiB. `latest-result.json` aponta a cópia mais recente e registra seu hash. O manifesto de criação só comprova integridade/descriptografia e catálogo; `restoreVerified: false` nele não deve ser trocado por aprovação de recuperação completa.

Antes de copiar para outro notebook, preserve o arquivo criptografado, seu manifesto e a frase em locais separados. O script de restauração resolve o nome do backup dentro de `backups/database/`, mesmo se o manifesto antigo contiver caminho absoluto de outra máquina. Nunca copiar dump aberto, `.env` ou senhas para o repositório. Cópia externa protegida precisa de destino aprovado; não foi configurada por este roteiro.

## Ensaiar sem acessar nenhum projeto remoto

```sh
pnpm test:restore
node tests/sql/backup.mjs
```

Os testes usam apenas dados fictícios e clusters PostgreSQL novos em portas livres de `127.0.0.1`. Não usam `DATABASE_URL`, `.env`, credenciais reais ou o serviço PostgreSQL instalado. Param os processos e removem somente seus diretórios temporários. Verificam criptografia, adulteração/frase errada, seleção de catálogo, compatibilidade, dependências, transação/rollback, contagens, ACL/RLS e recusa de importar de novo. Esses comandos são seguros para repetir e não repetem o ensaio real.

## Restauração remota controlada — referência operacional

```sh
node scripts/database-restore.mjs --help
node scripts/database-restore.mjs --restore
```

O segundo comando é **operacional**, não um teste unitário. Só deve ser usado após autorização e conferência de destino vazio. O destino fixo atual já está ocupado; ele será recusado sem exclusões. `--window` é opcional para manter uma janela interativa aberta ao terminar.

O operador informa a senha do **destino de teste**, depois a frase do backup existente. O script confere hash e projeto do manifesto, TLS, destino vazio, catálogo/colunas e dependências antes de importar. Não usa `--clean`, não remove tabelas, não desativa FKs/triggers e não altera `session_replication_role`. Estruturas gerenciadas de Auth/Storage e defaults de roles reservadas são preservados; customizações do app são selecionadas explicitamente. Tabela interna não suportada com dados ou coluna incompatível bloqueia o ensaio.

A importação usa transação única com `ON_ERROR_STOP`. Depois confere contagens, RLS, anônimos, conta proprietária e outras contas. Falha na importação reverte a transação; falha **depois** do commit produz `verification_failed`, não aprovação nem reversão retroativa. Se houver perda de conexão após envio da transação, o estado deve ser inspecionado antes de qualquer nova tentativa. SQL e dumps abertos permanecem em memória; mensagens brutas de banco não são exibidas. Relatórios e catálogo estrutural são locais e ignorados pelo Git.

## O que ainda não é recuperação completa

Não foram recuperados os arquivos físicos de Storage/avatares, senhas de roles, chaves de criptografia/Vault, segredos e implantação de Edge Functions, OAuth, SMTP, configuração de Auth/Realtime, DNS e hospedagem. Metadados de Storage no banco não equivalem aos arquivos. O arquivo pode conter hashes de senha e tokens: mantenha-o criptografado, com acesso restrito, inclusive no projeto isolado.

Recuperação completa exige inventário e cópia segura desses componentes, implantação compatível e teste separado de login, uploads e fluxos reais. Não confundir um novo teste sintético verde com a validação desse conjunto.

Referência oficial: [Backup e restore no Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). A adaptação deste repositório é específica para o backup Health365, não uma garantia genérica de compatibilidade com qualquer dump/plataforma.
