// Promote only the checked v31 candidate runtime to its exact original Sites checkout.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const repo=fileURLToPath(new URL('runtime/work/',import.meta.url));
const base=fileURLToPath(new URL('runtime/colony-v31-web/',import.meta.url));
const target=process.argv[2];
if(!target||!path.isAbsolute(target))throw Error('Supply the exact Sites checkout path');
const host=JSON.parse(fs.readFileSync(path.join(target,'.openai/hosting.json')));
if(!host.project_id||host.d1!=='DB')throw Error('Wrong target or database binding');
const manifest=JSON.parse(fs.readFileSync(path.join(base,'SHA256-RUNTIME.json'))).sha256;
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const worker='dist/server/index.js',dir='dist/client/_expo/static/js/web',index='dist/client/index.html';
const shell=Object.keys(manifest).find(f=>f.startsWith(dir+'/AppShell-'));
const entry=Object.keys(manifest).find(f=>f.startsWith(dir+'/index-'));
const live=execFileSync('git',['rev-parse','HEAD'],{cwd:target,encoding:'utf8'}).trim();
const supported=new Set(['8296e1bbfd2c44b69483f12ab85995084affc281','1d8118ae32dcc11357db3a163d9100f1e56ff8de','fea70cb6999af02aed251486d6fb5759d76c1fb3','89b5f5b0c376ca5acc47f29a474038c64611ecf6']);
if(!supported.has(live))throw Error('Unrecognized live Sites source '+live);
const changed=execFileSync('git',['status','--porcelain','--','dist','.openai/hosting.json'],{cwd:target,encoding:'utf8'}).trim();
if(changed)throw Error('Target has pending release changes');
for(const f of [shell,entry]){
 if(digest(fs.readFileSync(path.join(target,f)))!==manifest[f])throw Error('Not the original cached asset: '+f);
}
const candidate=fs.readFileSync(path.join(repo,shell));
const renamed='AppShell-'+digest(candidate).slice(0,32)+'.js';
const replace=(text,a,b)=>{const i=text.indexOf(a);if(i<0||text.indexOf(a,i+1)>=0)throw Error('Expected one '+a);return text.slice(0,i)+b+text.slice(i+a.length)};
const entryText=replace(fs.readFileSync(path.join(repo,entry),'utf8'),path.basename(shell),renamed);
const entryName='index-'+digest(entryText).slice(0,32)+'.js';
const html=replace(fs.readFileSync(path.join(repo,index),'utf8'),path.basename(entry),entryName);
fs.mkdirSync(path.join(target,dir),{recursive:true});
fs.writeFileSync(path.join(target,dir,renamed),candidate);
fs.writeFileSync(path.join(target,dir,entryName),entryText);
fs.writeFileSync(path.join(target,index),html);
fs.copyFileSync(path.join(repo,worker),path.join(target,worker));
console.log('Candidate:',entryName,renamed);
