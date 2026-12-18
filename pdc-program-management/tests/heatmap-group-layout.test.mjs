import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,next){return next(s.startsWith('.')&&!/\.\w+$/.test(s)&&c.parentURL?.includes('/src/lib/')?s+'.ts':s,c);}});
const {resolveHeatmap,standardCards,storedHeatmapConfig}=await import('../src/lib/heatmap-standards.ts');
const {duplicateHeatmapModule,newProjectHeatmapId,parseHeatmapConfig}=await import('../src/lib/schedule-dashboard.ts');
const {emptyDatabase,encodeReport,decodeReport}=await import('../src/lib/unified-database-model.ts');
hook.deregister();
const scope='iot:Watch/Band',sheet='SW Heatmap',saved={custom:[],hidden:[],order:[]};
test('project-local cards keep their chosen groups, risks and notes after a weekly database round trip',()=>{
 for(const [product,map] of [['iot:Earbuds',sheet],[scope,sheet],['phone','Camera Heatmap'],['phone','HW Heatmap']]){
   for(const templates of [[],[{scope:product,sheet:map,fields:standardCards(product,map),groupLayout:'horizontal'}]]){
     const existing=standardCards(product,map).find(f=>f.group)?.group || 'Device';
     const groups=[existing,'Project QA',''];
     const cards=groups.map(group=>({id:newProjectHeatmapId(group),label:'Project check',risk:'low'}));
     const initial=resolveHeatmap(templates,product,map,{}, {...saved,custom:cards});
     const record={'Options Config':JSON.stringify(storedHeatmapConfig(initial.config)),'Comments Config':JSON.stringify({[cards[1].id]:'Follow up'})};
     const version={report_version_id:'weekly-test',domain:map.split(' ')[0],section:'heatmap'};
     const reload=decodeReport({...emptyDatabase(),...encodeReport(version,record)},version);
     const result=resolveHeatmap(templates,product,map,reload,parseHeatmapConfig(reload['Options Config']));
     assert.deepEqual(cards.map(c=>result.modules.find(m=>m.id===c.id)?.group),groups);
     assert.equal(result.config.custom.find(c=>c.id===cards[1].id).risk,'low');
     assert.equal(JSON.parse(reload['Comments Config'])[cards[1].id],'Follow up');
     assert.equal(duplicateHeatmapModule(map,reload,null,result.modules),null);
     assert.equal(duplicateHeatmapModule(map,reload,null,[...result.modules,{...cards[0],id:newProjectHeatmapId(existing),group:existing}]),'Project check');
   }
 }
});
test('every product type and map supports both directions for groups and always uses rows for unnamed fields',()=>{
 for(const product of ['phone','iot:Watch/Band','iot:Earbuds','iot:New family'])for(const map of ['HW Heatmap','SW Heatmap','Camera Heatmap']){
   const fields=standardCards(product,map);
   const render=groupLayout=>resolveHeatmap([{scope:product,sheet:map,fields,groupLayout}],product,map,{},saved);
   const baseline=resolveHeatmap([],product,map,{},saved);
   for(const direction of ['horizontal','vertical'])assert.equal(render(direction).groupLayout,fields.some(f=>f.group)?direction:'horizontal');
   assert.equal(render(null).groupLayout,baseline.groupLayout);
 }
});
test('new and previously saved Watch/Band SW templates use rows; Camera and other scopes keep columns',()=>{
 for(const templates of [[],[{scope,sheet,fields:standardCards(scope,sheet)}]]){
   const watch=resolveHeatmap(templates,scope,sheet,{},saved);
   assert.equal(watch.groupLayout,'horizontal');
   assert.deepEqual(watch.groupNames,['Device','CA & Cloud & AI']);
   for(const family of [scope,'phone','iot:Earbuds']){
     const camera=resolveHeatmap(templates,family,'Camera Heatmap',{},saved);
     assert.equal(camera.groupLayout,'vertical');assert.deepEqual(camera.groupNames,['HW','IQ','SW','UX']);
   }
 }
});
test('an explicit change of layout changes neither groups nor project-specific cards, order or rating',()=>{
 const fields=standardCards(scope,sheet),config={custom:[{id:'local',label:'Review',risk:'high'}],hidden:[fields[0].id],order:['local']};
 const render=groupLayout=>resolveHeatmap([{scope,sheet,fields,groupLayout}],scope,sheet,{},config);
 assert.deepEqual(render('horizontal'),{...render('vertical'),groupLayout:'horizontal'});
});

test('a split Watch group keeps the rated project cards instead of the empty inherited cards after save and reload',()=>{
 const fields=standardCards(scope,sheet).map(f=>f.group==='CA & Cloud & AI'
   ?{...f,group:f.label.startsWith('CA:')?'Companion App':'Cloud & AI',label:f.label.split(': ')[1]}:f);
 const config={hidden:['watch-sw:AI: Functions'],order:['old-ai','old-ca'],custom:[
   {id:'watch-sw:CA: Functions',label:'',risk:null},{id:'watch-sw:AI: Functions',label:'',risk:null},
   {id:'old-ca',label:'CA: Function',risk:'low'},{id:'old-ai',label:'AI: Function',risk:'middle'},
   {id:'local',label:'Project-specific review',risk:'high'}]};
 const record={'Comments Config':'{"old-ca":"CA note","old-ai":"AI note"}'};
 const render=(cfg,standard=fields)=>resolveHeatmap([{scope,sheet,fields:standard}],scope,sheet,record,cfg);
 const first=render(config);
 for(const result of [first,render(storedHeatmapConfig(first.config))]){
   assert.deepEqual(result.groupNames,['Device','Companion App','Cloud & AI']);
   for(const [id,group,risk] of [['old-ca','Companion App','low'],['old-ai','Cloud & AI','middle']]){
     assert.deepEqual(result.modules.filter(m=>m.group===group&&m.label==='Functions'),[{id,label:'Functions',group}]);
     assert.equal(result.config.custom.find(c=>c.id===id).risk,risk);
     assert.ok(!result.config.hidden.includes(id));
   }
   assert.ok(result.modules.some(m=>m.id==='local'));assert.deepEqual(result.config.order,config.order);
 }
 const next=storedHeatmapConfig(first.config);
 next.hidden.push('old-ai');next.custom.find(c=>c.id==='old-ca').label='Local title';
 const renamed=render(next,fields.map(f=>f.group==='Companion App'?{...f,group:'CA'}:f));
 assert.deepEqual(renamed.modules.find(m=>m.id==='old-ca'),{id:'old-ca',label:'Local title',group:'CA'});
 assert.ok(renamed.config.hidden.includes('old-ai'));assert.ok(!renamed.modules.some(m=>m.id==='watch-sw:AI: Functions'));
 // Independent historical results must not be overwritten if both cards already have data.
 config.custom[0].risk='high';
 const conflict=render(config);
 assert.ok(conflict.modules.some(m=>m.id==='old-ca'));assert.ok(conflict.modules.some(m=>m.id==='watch-sw:CA: Functions'));
 assert.ok(!conflict.groupNames.includes('CA & Cloud & AI'));
});
