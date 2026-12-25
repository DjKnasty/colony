// Always rebuild from the verified, unpacked export. Neither runtime directory
// is a source of tracked edits. Requires Node 24, bash and unzip.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const here=fileURLToPath(new URL('.',import.meta.url));
const base=path.join(here,'runtime/colony-v31-web');
const work=path.join(here,'runtime/work');
const {values:opts}=parseArgs({options:{
  check:{type:'boolean'}, prepare:{type:'boolean'}, baseline:{type:'boolean'},
  module:{type:'string'}, port:{type:'string',default:'3000'}
}});
if(Number(process.versions.node.split('.')[0])<24)throw Error('Use Node.js 24 or newer');
if(!/^\d+$/.test(opts.port)||+opts.port<1||+opts.port>65535)throw Error('Invalid --port');
function run(cwd,command,...args){
  const r=spawnSync(command,args,{cwd,stdio:['inherit',opts.module?2:1,'inherit']});
  if(r.error)throw r.error;
  if(r.status!==0)process.exit(r.status??1);
}

run(here,'bash','unpack.sh');
const read=file=>fs.readFileSync(file,'utf8');
const manifest=JSON.parse(read(path.join(base,'SHA256-RUNTIME.json')));
const entries=Object.entries(manifest.sha256);
if(manifest.published_source_commit!=='8296e1bbfd2c44b69483f12ab85995084affc281'||entries.length!==77)
  throw Error('Expected the v31 export. Review modules.json before changing the baseline.');
for(const [file,hash] of entries){
  if(createHash('sha256').update(fs.readFileSync(path.join(base,file))).digest('hex')!==hash)
    throw Error('Modified v31 input: '+file+'. Move runtime/colony-v31-web aside and retry.');
}
const files={
  client:entries.find(([file])=>/\/AppShell-[\da-f]+\.js$/.test(file))[0],
  server:'dist/server/index.js'
};
const sources={},factories={client:new Map(),server:new Map()};
for(const [side,file] of Object.entries(files))sources[side]=read(path.join(base,file));
vm.runInNewContext(sources.client,{__d(fn,id){factories.client.set(id,fn.toString())}});
const prefix=sources.server.split('const {handleOnline}=load(0);')[0];
vm.runInNewContext(prefix+'\nmodules.forEach(capture)',{
  capture(fn,id){factories.server.set(id,fn.toString())}
});
const names=JSON.parse(read(path.join(here,'modules.json')));
function lookup(side,id){
  const value=factories[side]?.get(id);
  if(!value)throw Error('Unknown module '+side+':'+id+' (see web-playtest/modules.json)');
  return value;
}
for(const [side,map] of Object.entries(names))for(const id of Object.keys(map))lookup(side,+id);

// Work on one factory at a time. Refuse both ambiguous and obsolete anchors.
function replaceOnce(text,anchor,replacement,label){
  const pos=text.indexOf(anchor);
  if(!anchor||pos<0||text.indexOf(anchor,pos+1)>=0)
    throw Error(label+' needs one match for '+anchor.slice(0,90));
  return text.slice(0,pos)+replacement+text.slice(pos+anchor.length);
}
const originals=new Map();
function edit(side,id,before,after){
  const code=lookup(side,id), key=side+':'+id;
  if(!originals.has(key))originals.set(key,{side,id,code});
  factories[side].set(id,replaceOnce(code,before,after,key));
}
if(!opts.baseline){
  const dir=path.join(here,'edits');
  for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.mjs')).sort()){
    const recipe=await import(pathToFileURL(path.join(dir,file)));
    recipe.default({edit,lookup});
  }
}
for(const {side,id,code} of originals.values()){
  sources[side]=replaceOnce(sources[side],code,lookup(side,id),side+':'+id);
}
if(opts.module){
  const [side,id]=opts.module.split(':');
  console.log('('+lookup(side,Number(id))+')');
  process.exit(0);
}
new vm.Script(sources.client);
run(base,process.execPath,'--check',files.server);
const root=opts.baseline?base:work;
if(root===work){
  // Only managed output is disposable. Never clean an unrecognized workspace.
  const marker=path.join(work,'.colony-build');
  if(fs.existsSync(work)&&!fs.existsSync(marker))throw Error('Move unrecognized '+work+' aside first.');
  fs.mkdirSync(work,{recursive:true});
  fs.writeFileSync(marker,manifest.published_source_commit);
  fs.cpSync(base,work,{recursive:true});
  for(const [side,file] of Object.entries(files))
    fs.writeFileSync(path.join(work,file),sources[side]);
  run(work,process.execPath,'--check',files.server);
}
console.log('Verified 77 inputs. Ready at',root);
if(!opts.prepare){
  run(root,process.execPath,'release-timber-worker/verify.mjs');
  run(root,process.execPath,path.join(here,'checks/parity.mjs'));
  if(!opts.baseline){
    run(root,process.execPath,path.join(here,'checks/friend-lobby.mjs'));
    run(root,process.execPath,path.join(here,'checks/nursery-queue.mjs'));
    run(root,process.execPath,path.join(here,'checks/group-lobby-server.mjs'));
    run(root,process.execPath,path.join(here,'checks/group-lobby-client.mjs'));
    run(root,process.execPath,path.join(here,'checks/map-pan-intent.mjs'));
    run(root,process.execPath,path.join(here,'checks/scout-race-recovery.mjs'));
    run(root,process.execPath,path.join(here,'checks/gatherer-danger.mjs'));
    run(root,process.execPath,path.join(here,'checks/playtest-fixes.mjs'));
  }
  if(!opts.baseline){
    run(root,process.execPath,path.join(here,'checks/room-controller.mjs'));
    run(root,process.execPath,path.join(here,'checks/next-move.mjs'));
  }
  run(root,process.execPath,'release-v16-draft/verify-friend-room.mjs');
  if(!opts.check){
    console.log('Open http://localhost:'+opts.port+' · disposable local rooms · Ctrl-C to stop');
    run(root,process.execPath,'scripts/preview-online.mjs','--port',opts.port);
  }
}
