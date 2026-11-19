import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { verifyPublicPackage } from '../scripts/public-package.mjs';

function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), 'health365-package-test-'));
  const put = (file, text = file) => { mkdirSync(join(root, file, '..'), {recursive:true}); writeFileSync(join(root, file), text); };
  try {
    for (const file of ['index.html','manifest.json','sw.js','pages/dashboard.html','pages/mobile-diagnostico.html',
      'assets/js/app.js','assets/css/mobile-diagnostic.css','assets/js/mobile/native-diagnostic.js',
      'assets/images/Captura de tela 2025-07-21 074350.png','deploy/cloudflare/_headers','deploy/cloudflare/404.html']) put(file);
    mkdirSync(join(root,'dist'));
    for (const path of ['index.html','manifest.json','sw.js','pages','assets']) cpSync(join(root,path),join(root,'dist',path),{recursive:true});
    for(const path of ['pages/mobile-diagnostico.html','assets/css/mobile-diagnostic.css','assets/js/mobile/native-diagnostic.js']) {
      rmSync(join(root,'dist',path),{force:true});
    }
    run({root,put,web:()=>{
      rmSync(join(root,'dist/assets/images/Captura de tela 2025-07-21 074350.png'));
      for(const path of ['pages/mobile-diagnostico.html','assets/css/mobile-diagnostic.css','assets/js/mobile/native-diagnostic.js']) {
        rmSync(join(root,'dist',path),{force:true});
      }
      for (const path of ['_headers','404.html']) cpSync(join(root,'deploy/cloudflare',path),join(root,'dist',path));
    },removeDiagnostics:()=>{
      for(const path of ['pages/mobile-diagnostico.html','assets/css/mobile-diagnostic.css','assets/js/mobile/native-diagnostic.js']) {
        rmSync(join(root,'dist',path),{force:true});
      }
    }});
  } finally { rmSync(root,{recursive:true,force:true}); }
}

test('mobile exige todos os assets, inclusive imagem não publicada na web',()=>fixture(({root})=>{
  assert.equal(verifyPublicPackage(root,'dist','mobile').sourceFiles,6);
  rmSync(join(root,'dist/assets/images/Captura de tela 2025-07-21 074350.png'));
  assert.throws(()=>verifyPublicPackage(root,'dist','mobile'),/cópia ausente/);
}));
test('web aceita apenas a exclusão deliberada e exige headers e 404 corretos',()=>fixture(({root,put,web})=>{
  web(); assert.equal(verifyPublicPackage(root,'dist','web').sourceFiles,5);
  put('dist/_headers','desatualizado');
  assert.throws(()=>verifyPublicPackage(root,'dist','web'),/Configuração Cloudflare/);
}));
test('nenhum perfil mascara alteração de JS ou ausência de página',()=>fixture(({root,put,web})=>{
  web(); put('dist/assets/js/app.js','alterado');
  assert.throws(()=>verifyPublicPackage(root,'dist','web'),/cópia ausente\/desatualizada/);
  put('dist/assets/js/app.js','assets/js/app.js'); rmSync(join(root,'dist/pages/dashboard.html'));
  assert.throws(()=>verifyPublicPackage(root,'dist','web'),/dashboard.html/);
}));
test('web recusa reintrodução da imagem excluída',()=>fixture(({root,put,web})=>{
  web(); put('dist/assets/images/Captura de tela 2025-07-21 074350.png');
  assert.throws(()=>verifyPublicPackage(root,'dist','web'),/Asset excluído/);
}));
test('pacotes mobile e web omitem a ferramenta local de diagnóstico sem apagar os fontes',()=>fixture(({root,web})=>{
  assert.equal(verifyPublicPackage(root,'dist','mobile').sourceFiles,6);
  assert.ok(existsSync(join(root,'pages/mobile-diagnostico.html')));
  web();
  assert.equal(verifyPublicPackage(root,'dist','web').sourceFiles,5);
}));
test('o pacote rejeita se uma tela de diagnóstico local for recolocada',()=>fixture(({root,put})=>{
  put('dist/pages/mobile-diagnostico.html');
  assert.throws(()=>verifyPublicPackage(root,'dist','mobile'),/Ferramenta local de diagnóstico ainda empacotada/);
}));
test('pacotes recusam arquivos privados extras mesmo com assets corretos',()=>{
  for(const file of ['.env.local','backups/database/test.h365backup','supabase/test.sql','android/signing.keystore']) {
    fixture(({root,put})=>{put('dist/'+file);assert.throws(()=>verifyPublicPackage(root,'dist','mobile'),/não distribuível/);});
  }
});
