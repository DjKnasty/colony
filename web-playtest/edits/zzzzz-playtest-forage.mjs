// Re-evaluate Auto Forage against current stocks, dawn upkeep and storage caps.
// Human workers previously kept a stale patch even after the colony's need changed,
// and protein/material targets stayed at the AI lab defaults of 0.
export default function({edit}){
  const client=(from,to)=>edit('client',1164,from,to);
  const server=(from,to)=>edit('server',31,from,to);

  const needFn=`
function colonyForageNeed(colony,stocks,materialTarget){
  const upkeep=typeof colony.upkeepPerTurn==='function'?colony.upkeepPerTurn():{sugar:0,protein:0};
  const sugar=stocks.sugar??stocks.SUGAR??0, protein=stocks.protein??stocks.PROTEIN??0, material=stocks.material??stocks.MATERIAL??0;
  const sugarFloor=Math.max(6,(upkeep.sugar||0)*2.5+4);
  const proteinFloor=Math.max(6,(upkeep.protein||0)*2.5+4);
  const sugarGap=Math.max(0,sugarFloor-sugar);
  const proteinGap=Math.max(0,proteinFloor-protein);
  const materialGap=Math.max(0,(materialTarget??12)-material);
  const foodCritical=sugar<(upkeep.sugar||0)+2||protein<(upkeep.protein||0)+2||sugar<4||protein<4;
  if(foodCritical) return proteinGap>sugarGap?'protein':sugarGap>proteinGap?'sugar':protein<=sugar?'protein':'sugar';
  if(materialGap>=4 && sugar+protein>=16 && materialGap>=Math.max(sugarGap,proteinGap)) return 'material';
  if(proteinGap===0 && sugarGap===0 && materialGap>0) return 'material';
  if(proteinGap>sugarGap) return 'protein';
  if(sugarGap>proteinGap) return 'sugar';
  return protein<=sugar?'protein':'sugar';
}
`;

  client('function h(a,n,u,d,l,f,y,m,g){', needFn+'function h(a,n,u,d,l,f,y,m,g){');
  client(
    "function h(a,n,u,d,l,f,y,m,g){const p=(0,r.memberDef)(u).cargo_resource,h=l[s.PROTEIN]<l[s.SUGAR]?s.PROTEIN:s.SUGAR,R=!(0,t.factionHasRule)(n.faction,'no_chambers')&&l[s.MATERIAL]<f&&l[s.SUGAR]+l[s.PROTEIN]>(y>0?20:25),A=p??(l[s.PROTEIN]<m?s.PROTEIN:R?s.MATERIAL:h);",
    "function h(a,n,u,d,l,f,y,m,g){const p=(0,r.memberDef)(u).cargo_resource,A=p??colonyForageNeed(n,{sugar:l[s.SUGAR],protein:l[s.PROTEIN],material:l[s.MATERIAL]},f);"
  );
  client(
    '+(f.type===A?0:f.type===s.MATERIAL?12:4)',
    '+(f.type===A?0:6+Math.max(0,((l[f.type]??0)-(l[A]??0))/4))'
  );
  client(
    'const M=C[s.PROTEIN]<k?s.PROTEIN:v&&C[s.MATERIAL]<v&&C[s.SUGAR]+C[s.PROTEIN]>20?s.MATERIAL:void 0;if(M&&N?.type!==M&&!(0,r.memberDef)(f).cargo_resource)N=void 0;',
    'const need=colonyForageNeed(y,{sugar:C[s.SUGAR],protein:C[s.PROTEIN],material:C[s.MATERIAL]},S);const M=need;if(M&&N?.type!==M&&!(0,r.memberDef)(f).cargo_resource)N=void 0;'
  );
  client(
    "const food=stocks.protein<stocks.sugar?'protein':'sugar';\n    const labProtein=stocks.protein<targets.protein;\n    const material=!D.defs.factionHasRule(colony.faction,'no_chambers') &&\n        stocks.material<targets.material && stocks.sugar+stocks.protein>(targets.labMaterial>0?20:25);\n    const want=only??(labProtein?'protein':material?'material':food);",
    "const want=only??colonyForageNeed(colony,stocks,targets.material);"
  );
  client(
    `    if(!only&&!labProtein){
        if(want!=='material')kinds.push(want==='sugar'?'protein':'sugar');
        else if(!colony.isAI)kinds.push(food,food==='sugar'?'protein':'sugar');
    }`,
    `    if(!only){
        if(want!=='material')kinds.push(want==='sugar'?'protein':'sugar');
        else kinds.push('protein','sugar');
    }`
  );

  server('function chooseNode(', needFn+'function chooseNode(');
  server(
    `    const food = stocks[ledger_1.PROTEIN] < stocks[ledger_1.SUGAR] ? ledger_1.PROTEIN : ledger_1.SUGAR;
    const needMaterial = !(0, defs_1.factionHasRule)(colony.faction, 'no_chambers') && stocks[ledger_1.MATERIAL] < materialTarget &&
        stocks[ledger_1.SUGAR] + stocks[ledger_1.PROTEIN] > (labMaterialTarget > 0 ? 20 : 25);
    const want = only ?? (stocks[ledger_1.PROTEIN] < labProteinTarget ? ledger_1.PROTEIN : needMaterial ? ledger_1.MATERIAL : food);`,
    `    const want = only ?? colonyForageNeed(colony,{sugar:stocks[ledger_1.SUGAR],protein:stocks[ledger_1.PROTEIN],material:stocks[ledger_1.MATERIAL]}, materialTarget);`
  );
  server(
    `(n.type === want ? 0 : n.type === ledger_1.MATERIAL ? 12 : 4)`,
    `(n.type === want ? 0 : 6 + Math.max(0, ((stocks[n.type]??0) - (stocks[want]??0)) / 4))`
  );
  server(
    `        const labResource = stocks[ledger_1.PROTEIN] < labProteinTarget ? ledger_1.PROTEIN :
            labMaterialTarget && stocks[ledger_1.MATERIAL] < labMaterialTarget && stocks[ledger_1.SUGAR] + stocks[ledger_1.PROTEIN] > 20 ? ledger_1.MATERIAL : undefined;`,
    `        const labResource = colonyForageNeed(colony,{sugar:stocks[ledger_1.SUGAR],protein:stocks[ledger_1.PROTEIN],material:stocks[ledger_1.MATERIAL]}, materialTarget);`
  );
  server(
    "    const want=only??(labProtein?'protein':material?'material':food);",
    "    const want=only??colonyForageNeed(colony,stocks,targets.material);"
  );
}
