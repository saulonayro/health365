import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { createUiServer } from './ui-server.mjs';

test('isolated UI preview serves only canonical public files and trusted loopback Host', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'health365-ui-boundary-'));
  let server;
  try {
    const root=join(temp,'site');
    for (const folder of ['pages','assets/vendor/workout-readers','tests','server','.git']) await mkdir(join(root,folder),{recursive:true});
    for (const [name,value] of Object.entries({
      'index.html':'<body>Public</body>','pages/example.html':'<script src="../assets/vendor/supabase-js.js"></script><body>Public</body>',
      'pages/treinos-arquivos.html':'<body>Reader</body>', 'assets/a b.css':'public css',
      'assets/vendor/workout-readers/model.traineddata.gz':'public model','assets/vendor/workout-readers/LICENSE':'public license',
      'assets/vendor/workout-readers/module.wasm':'public wasm', '.env.synthetic':'PRIVATE MARKER',
      'server/private.js':'PRIVATE MARKER','.git/config':'PRIVATE MARKER','tests/not-public.js':'PRIVATE MARKER',
      'tests/ui-fixture.js':'public fixture','tests/settings-ui-fixture.js':'public settings','tests/login-ui-fixture.js':'public login'
    })) await writeFile(join(root,name),value);
    await mkdir(join(temp,'outside'));
    await writeFile(join(temp,'outside','marker.js'),'PRIVATE MARKER');
    await symlink(join(root,'server'),join(root,'assets','private-link'),process.platform==='win32'?'junction':'dir');
    await symlink(join(temp,'outside'),join(root,'assets','outside-link'),process.platform==='win32'?'junction':'dir');
    await symlink(join(root,'assets','vendor'),join(root,'assets','public-link'),process.platform==='win32'?'junction':'dir');
    server=await createUiServer({root});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const port=server.address().port;
    const get=(path,host=`127.0.0.1:${port}`,method='GET')=>new Promise((resolve,reject)=>{
      const req=request({host:'127.0.0.1',port,path,method,headers:host===null?{}:{Host:host},setHost:false},res=>{
        let body='';res.on('data',d=>body+=d);res.on('end',()=>resolve({status:res.statusCode,body,headers:res.headers}));
      }); req.on('error',reject);req.end();
    });
    for (const path of ['/assets/%2e%2e%2f.env.synthetic','/assets/../.env.synthetic','/assets/%2e%2e%5cserver%5cprivate.js',
      '/assets/%2f..%2fserver/private.js','/assets/.git/config','/.git/config','/server/private.js','/tests/not-public.js',
      '/assets/private-link/private.js','/assets/outside-link/marker.js','/assets/%00x','/assets/%ZZ','//attacker.invalid/assets/x','/assets\\..\\.env.synthetic']) {
      const result=await get(path);assert.notEqual(result.status,200,path);assert.ok(!result.body.includes('PRIVATE MARKER'),path);
    }
    assert.ok([400,403].includes((await get('/',null)).status)); // Node may reject missing HTTP/1.1 Host before the handler.
    for(const host of ['attacker.invalid',`localhost:${port+1}`,`127.0.0.1:${port}.evil`]) assert.equal((await get('/',host)).status,403);
    assert.equal((await get('/',undefined,'POST')).status,404);
    for(const path of ['/assets/a%20b.css?q=1','/tests/ui-fixture.js','/tests/settings-ui-fixture.js','/tests/login-ui-fixture.js',
      '/assets/vendor/workout-readers/model.traineddata.gz','/assets/vendor/workout-readers/module.wasm','/assets/vendor/workout-readers/LICENSE',
      '/assets/public-link/workout-readers/LICENSE']) assert.equal((await get(path)).status,200,path);
    const html=await get('/pages/example.html',`localhost:${port}`);
    assert.match(html.body,/tests\/ui-fixture.js/);assert.match(html.body,/dados fictícios/);
    assert.match(html.headers['content-security-policy'],/connect-src 'none'/);
    assert.equal(html.headers['cache-control'],'no-store');
    assert.equal(html.headers['x-content-type-options'],'nosniff');
    const reader=await get('/pages/treinos-arquivos.html');
    assert.ok(reader.headers['content-security-policy'].includes(`connect-src http://127.0.0.1:${port}/assets/vendor/workout-readers/`));
  } finally {
    if(server) await new Promise(resolve=>server.close(resolve));
    // Only the mkdtemp-created synthetic tree, never a repository directory.
    await rm(temp,{recursive:true,force:true});
  }
});
