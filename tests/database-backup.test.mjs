import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sealBackup, openBackup, backupConnection, backupFailure, backupCertificateBundle } from '../scripts/database-backup.mjs';
import {X509Certificate} from 'node:crypto';
import {rootCertificates} from 'node:tls';

test('backup criptografado pode ser aberto, sem senha ou dados visíveis no arquivo', async () => {
  const source=Buffer.from('PGDMP\0dados privados de teste');
  const passphrase='frase exclusiva para backup de teste';
  const sealed=await sealBackup(source,passphrase);
  assert.ok(!sealed.includes(source));
  assert.ok(!sealed.includes(Buffer.from(passphrase)));
  assert.deepEqual(await openBackup(sealed,passphrase),source);
  assert.notDeepEqual(sealed,await sealBackup(source,passphrase));
});

test('senha errada, alteração e truncamento não liberam conteúdo do backup', async () => {
  const sealed=await sealBackup(Buffer.from('PGDMP\0conteudo'),'frase de backup suficientemente longa');
  await assert.rejects(()=>openBackup(sealed,'outra frase de backup suficientemente longa'));
  const altered=Buffer.from(sealed); altered[55]^=1;
  await assert.rejects(()=>openBackup(altered,'frase de backup suficientemente longa'));
  await assert.rejects(()=>openBackup(sealed.subarray(0,30),'frase de backup suficientemente longa'));
  await assert.rejects(()=>sealBackup(Buffer.from('x'),'curta'));
});

test('backup tem destino fixo Health365, TLS verificado e sessão somente leitura', () => {
  const connection=backupConnection('segredo que nunca entra nos argumentos','C:/certificado-publico.pem');
  assert.equal(connection.env.PGUSER,'postgres.qvlrehdgsdlpgjyhllbc');
  assert.equal(connection.env.PGHOST,'aws-0-sa-east-1.pooler.supabase.com');
  assert.equal(connection.env.PGSSLMODE,'verify-full');
  assert.match(connection.env.PGOPTIONS,/default_transaction_read_only=on/);
  assert.ok(!connection.args.join(' ').includes(connection.env.PGPASSWORD));
  assert.deepEqual(connection.args,['--format=custom','--compress=gzip:6','--no-password','--lock-wait-timeout=5000']);
});

test('falhas de exportação são classificadas sem revelar stderr, senha ou dados', () => {
  assert.equal(backupFailure('password authentication failed; SECRET; personal row'),'authentication');
  assert.equal(backupFailure('certificate verify failed; SECRET'),'tls');
  assert.equal(backupFailure('permission denied for table private'),'permission');
  assert.equal(backupFailure('timeout expired'),'network');
  assert.equal(backupFailure('unexpected private contents'),'export');
});

test('TLS inclui a CA oficial Supabase validada, sem aceitar substituta ou CA expirada', async () => {
  const bundle=await backupCertificateBundle();
  assert.equal(new X509Certificate(bundle).fingerprint256,'80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA');
  assert.ok(bundle.includes(rootCertificates[0]));
  await assert.rejects(()=>backupCertificateBundle(rootCertificates[0]),/tls_ca_untrusted/);
  await assert.rejects(()=>backupCertificateBundle(undefined,Date.parse('2032-01-01')),/tls_ca_untrusted/);
});
