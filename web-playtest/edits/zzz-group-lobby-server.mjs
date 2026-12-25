// Group rooms use the existing row and commit by revision, but segregate their
// server-only metadata by room ID. Legacy room format and saves are untouched.
export default function({edit,lookup}){
  const room=(before,after)=>edit('server',0,before,after);
  const source=lookup('server',0);
  const route=source.split('\n').find(x=>x.includes('const url = new URL')&&x.includes('lobby-'));
  room(route,route.replace('lobby-[adtep][sml]-','lobby-[adtep][sml]-|group-[adtep][sml][234]-'));
  room("        if (!id) {","        if(id?.startsWith('group-'))return await handleGroup(req,db,id,action,t,compact,url);\n        if (!id) {");
  room("            const settings=b.mode!==undefined||b.size!==undefined;","            if(b.players!==undefined||b.bots!==undefined)return await createGroup(db,b,hostFaction,seatToken,invite,t,compact);\n            const settings=b.mode!==undefined||b.size!==undefined;");
  room("function makeLobbyWorld(id,host,guest,settings,upgraded){","function makeLobbyWorld(id,host,guest,settings,upgraded,groupSeats){");
  room("[{owner:'human:1',faction:host},{owner:'human:2',faction:guest}],","groupSeats??[{owner:'human:1',faction:host},{owner:'human:2',faction:guest}],");
  room("'friend_victory','map_size'].includes(k)","'friend_victory','map_size','no_turn_limit'].includes(k)");
  edit('server',56,"if (!world.winner && world.turn >= (0, victoryRules_1.victoryTurnLimit)(world)","if (!world.winner && !world.flags.no_turn_limit && world.turn >= (0, victoryRules_1.victoryTurnLimit)(world)");
  const execute=source.slice(source.indexOf("            const order = parseOrder(b, w, seat)"),source.indexOf("        else if (action === 'end') {"));
  if(!execute.includes('executeInstantOrder')||!execute.includes('checkVictory'))throw Error('Missing shared room order implementation');
  room("async function handleOnline(req, env) {",String.raw`
const groupCaps={small:5,medium:8,large:8};
const groupMeta=row=>JSON.parse(row.report);
function groupView(row,state,seat,compact,prepared){
    const v=asView({...row,report:null},seat,compact,prepared,state.turnReport);
    v.ready=Object.fromEntries(state.seats.map(({seat})=>[seat,state.ready.includes(seat)]));
    const names=state.seats.map(({seat,faction})=>({seat,faction}));
    v.lobby={...state.settings,joinedCount:state.seats.length,seats:names};
    return v;
}
async function createGroup(db,b,hostFaction,seatToken,invite,t,compact){
    if(!Object.hasOwn(lobbyModes,b.mode)||!Object.hasOwn(lobbySizes,b.size)
      ||!Number.isInteger(b.players)||b.players<2||b.players>4
      ||!Array.isArray(b.bots)||b.bots.length>4||b.players+b.bots.length>groupCaps[b.size]
      ||b.bots.some(f=>f!==null&&!sim_1.ROSTER.includes(f)))return error('Check player count, computer colonies and map size',400);
    const roomId='group-'+lobbyModes[b.mode]+lobbySizes[b.size]+b.players+'-'+rand(16);
    const hostHash=await digest(seatToken),state={settings:{mode:b.mode,size:b.size,players:b.players,bots:b.bots},
        seats:[{seat:'col1',hash:hostHash,faction:hostFaction}],ready:[],turnReport:null};
    await db.prepare('DELETE FROM colony_rooms WHERE id IN (SELECT id FROM colony_rooms WHERE expires_at<=? LIMIT 20)').bind(t).run();
    const saved=await db.prepare('INSERT INTO colony_rooms(id,host_hash,invite_hash,host_faction,expires_at,created_at,report) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM colony_rooms WHERE created_at>?)<1000 AND (SELECT COUNT(*) FROM colony_rooms)<5000')
      .bind(roomId,hostHash,await digest(invite),hostFaction,t+WAIT_TTL,t,JSON.stringify(state),t-3600).run();
    if(!saved.meta.changes)return error('The playtest is full. Try again later.',429);
    return res({roomId,seatToken,seat:'col1',invite,view:groupView({id:roomId,revision:0},state,'col1',compact)},201);
}
function groupLineup(state){
    const humans=state.seats.map(({faction},i)=>({owner:'human:'+(i+1),faction}));
    const used=new Set([...humans.map(s=>s.faction),...state.settings.bots.filter(Boolean)]);
    const rng=new Uint32Array(state.settings.bots.length);
    crypto.getRandomValues(rng);
    const bots=state.settings.bots.map((f,i)=>{
        if(!f){const available=sim_1.ROSTER.filter(x=>!used.has(x)),pool=available.length?available:sim_1.ROSTER;
            f=pool[rng[i]%pool.length];}
        used.add(f);
        return {owner:'ai:'+ (i+1),faction:f};
    });
    return [...humans,...bots];
}
async function handleGroup(req,db,id,action,t,compact,url){
    const post=req.method==='POST',syncError=()=>error('Match changed. Refresh and try again.',409);
    if(action==='join'){
        if(!post)return error('Use POST to join',405);
        const b=await readBody(req);
        if(typeof b.invite!=='string'||!digestPattern.test(b.invite))return error('Invalid or expired invite',404);
        // For newer clients, a browser-generated seat key keeps Join idempotent
        // even if the successful reply is lost. Older clients may omit it.
        if(b.joinKey!==undefined&&(typeof b.joinKey!=='string'||!digestPattern.test(b.joinKey)))return error('Invalid join key',400);
        const secret=b.joinKey??rand(24),hash=await digest(secret),inv=await digest(b.invite);
        for(let attempt=0;attempt<4;attempt++){
            const row=await db.prepare('SELECT id,revision,report,world IS NOT NULL AS started FROM colony_rooms WHERE id=? AND invite_hash=? AND expires_at>?')
              .bind(id,inv,t).first();
            if(!row)return error('Invalid or expired invite',404);
            const state=groupMeta(row);
            const seated=state.seats.find(x=>x.seat!=='col1'&&x.hash===hash);
            if(seated){
                const resumed=row.started?await db.prepare('SELECT id,revision,report,world FROM colony_rooms WHERE id=? AND expires_at>?').bind(id,t).first():row;
                if(!resumed)return error('Invalid or expired invite',404);
                return res({roomId:id,seatToken:secret,seat:seated.seat,view:groupView(resumed,groupMeta(resumed),seated.seat,compact)},201);
            }
            if(row.started||state.seats.length>=state.settings.players)return error('The lobby is full',409);
            const used=new Set(state.seats.map(x=>x.faction));
            const faction=checkedFaction(b.faction,sim_1.ROSTER.find(f=>!used.has(f))??sim_1.ROSTER[0]);
            const seat='col'+(state.seats.length+1);
            state.seats.push({seat,hash,faction});
            const upd=await db.prepare('UPDATE colony_rooms SET report=?,revision=revision+1,expires_at=? WHERE id=? AND revision=? AND world IS NULL AND expires_at>?')
              .bind(JSON.stringify(state),t+WAIT_TTL,id,row.revision,t).run();
            if(upd.meta.changes)return res({roomId:id,seatToken:secret,seat,view:groupView({...row,revision:row.revision+1},state,seat,compact)},201);
        }
        return syncError();
    }
    if(action?!post:req.method!=='GET')return error('Unsupported room action',405);
    const bearer=/^Bearer ([0-9a-f]{48})$/.exec(req.headers.get('Authorization')??'');
    if(!bearer)return error('Room seat required',401);
    const hash=await digest(bearer[1]),since=url.searchParams.get('since');
    const conditional=!action&&since!==null&&/^\d{1,9}$/.test(since);
    // Match and seat verification happen before any world or report data is returned.
    // The unchanged path skips both payloads, just like v32.
    const where=" FROM colony_rooms WHERE id=? AND expires_at>? AND EXISTS(SELECT 1 FROM json_each(colony_rooms.report,'$.seats') WHERE json_extract(value,'$.hash')=?)";
    const row=conditional
        ? await db.prepare('SELECT id,revision,CASE WHEN revision<>? THEN world END AS world,CASE WHEN revision<>? THEN report END AS report'+where)
              .bind(Number(since),Number(since),id,t,hash).first()
        : await db.prepare('SELECT id,revision,world,report'+where).bind(id,t,hash).first();
    if(!row)return error('Seat or room expired',403);
    if(conditional&&row.revision===Number(since))return new Response(null,{status:204,headers:cache});
    const state=groupMeta(row),seat=state.seats.find(x=>x.hash===hash).seat;
    if(!action)return res(groupView(row,state,seat,compact));
    if(action==='start'){
        if(seat!=='col1')return error('Only the host can start this match',401);
        if(row.world)return res(groupView(row,state,seat,compact));
        if(state.seats.length!==state.settings.players)return error('Waiting for invited players',409);
        const world=makeLobbyWorld(id,null,null,state.settings,true,groupLineup(state));
        world.flags.no_turn_limit=1;
        const ok=await db.prepare('UPDATE colony_rooms SET world=?,revision=revision+1,expires_at=? WHERE id=? AND revision=? AND world IS NULL AND expires_at>?')
          .bind(JSON.stringify(world.toJSON()),t+TTL,id,row.revision,t).run();
        if(!ok.meta.changes)return syncError();
        return res(groupView({...row,revision:row.revision+1},state,seat,compact,world));
    }
    const b=await readBody(req);
    if(b.revision!==row.revision)return syncError();
    if(!row.world)return error('Waiting for the host to start',409);
    const w=sim_1.World.fromJSON(JSON.parse(row.world));
    if(w.winner)return error('The match has ended',409);
    if(w.colonies[seat].eliminated)return error('Your colony was eliminated',409);
    if(state.ready.includes(seat))return error('Your turn is already submitted',409);
    let result,wroteWorld=true;
    if(action==='order'||action==='preview'){
`+execute+String.raw`
    else if(action==='end'){
        state.ready.push(seat);
        const needed=state.seats.filter(x=>!w.colonies[x.seat].eliminated);
        if(needed.every(x=>state.ready.includes(x.seat))){
            const sim=new sim_1.Simulation(w);
            sim.runTurn();
            state.turnReport=sim.report;
            state.ready=[];
        }else wroteWorld=false;
    }else return error('Unknown action',404);
    const upd=wroteWorld
        ? await db.prepare('UPDATE colony_rooms SET world=?,report=?,revision=revision+1,expires_at=? WHERE id=? AND revision=? AND expires_at>?')
            .bind(JSON.stringify(w.toJSON()),JSON.stringify(state),t+TTL,id,row.revision,t).run()
        : await db.prepare('UPDATE colony_rooms SET report=?,revision=revision+1,expires_at=? WHERE id=? AND revision=? AND expires_at>?')
            .bind(JSON.stringify(state),t+TTL,id,row.revision,t).run();
    if(!upd.meta.changes)return syncError();
    const v=groupView({...row,revision:row.revision+1},state,seat,compact,w);
    if(result)v.result=result;
    return res(v);
}
async function handleOnline(req, env) {`);
}
