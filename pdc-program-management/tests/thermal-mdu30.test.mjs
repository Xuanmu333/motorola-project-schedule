import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyDatabaseLimits,applySheet13Limits,limitHeaders,parseTemplates,runRows,BASE,EXTRA,readingStatus,thermalReadingRow,thermalReadingText} from '../src/lib/thermal-mdu30.ts';
const s=[['scenario_id','scenario_name','version_code','scenario_order','ambient_c','duration_min','category'],['v10a','Video','V10','1','35','10','General Test'],['v09a','Video','V09','1','25','10','General Test']];
const f=[['scenario_id','field_code','field_label','field_order','value_type','slot_start','limit_kind','limit_c'],['v10a','front','Front','1','decimal','1','specified','48'],['v10a','front','Front','1','decimal','2','specified','50'],['v09a','front','Front','1','decimal','1','specified','42']];
const defs=parseTemplates(s,f),headers=[...BASE,...EXTRA], id=crypto.randomUUID();
test('normalized limits use the scenario and surface pair, preserve blanks, reject orphan or duplicate keys',()=>{
 const rows=[['v10a','front','48'],['v10a','backlight','50'],['v09a','front','42'],['v09a','backlight']];
 const parsed=applyDatabaseLimits(defs,[limitHeaders,...rows]);
 assert.equal(parsed[1].surfaceLimits.Backlight,null);
 assert.deepEqual(thermalReadingRow(BASE,['QA','V10','General Test','Video','48','51'],parsed).cells.slice(0,2).map(c=>c.status),['within','over']);
 for(const bad of [rows[0],['bad','front','42'],['v09a','unknown','1'],['v09a','back_glass','bad']])assert.throws(()=>applyDatabaseLimits(defs,[limitHeaders,...rows,bad]));
});
test('Sheet13 limits are keyed by version, category, scenario and surface, independent of sample slot',()=>{
 const h=['Scenarios','Category','Test scenarios','Backlight','Front','Back Metal','Back Glass','Back Plastic/PU','Metal Frame'];
 const v10=['V10','General Test','Video','50','48','47','47.5','47.5','47'];
 const v09=['V09','General Test','Video','','42'];
 const t=applySheet13Limits(defs,[h,v09,v10]);
 const cells=(v)=>thermalReadingRow(BASE,['QA',v,'General Test','Video','48.5','50'],t).cells;
 assert.deepEqual(cells('V10').slice(0,2).map(c=>[c.limit,c.status]),[[48,'over'],[50,'within']]);
 assert.deepEqual(cells('V09').slice(0,2).map(c=>c.limit),[42,null]);
 assert.deepEqual(t[0].fields.filter(f=>f.code==='front').map(f=>f.limit),[48,48]);
 const saved=runRows({id,project:'QA',form:'Bar',version:'V10',entries:[{scenario:'v10a',posture:'',values:{'backlight:1':'49.5'}}]},t,headers);
 assert.equal(saved[0][BASE.indexOf('Backlight')],49.5);
 assert.equal(thermalReadingRow(BASE,['QA','V09','General Test','Video','42'],applySheet13Limits(defs,[h,v10])).cells[0].limit,null);
 assert.throws(()=>applySheet13Limits(defs,[h,v10,v10]),/duplicate/);
 assert.throws(()=>applySheet13Limits(defs,[h,[...v09.slice(0,3),'bad']]),/Invalid/);
});
const entry=(posture)=>({scenario:'v10a',posture,values:{'front:1':'0','front:2':'50.5'}});
const run={id,project:'QA',form:'Foldable',version:'V10',entries:[entry('Close'),entry('Open')]};
test('one run may have independent readings per posture and slot; blank never becomes zero',()=>{
 const rows=runRows(run,defs,headers).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])));
 assert.deepEqual(rows.map(r=>[r.Posture,r.Slot,r.Front]),[['Close',1,0],['Close',2,50.5],['Open',1,0],['Open',2,50.5]]);
 assert.ok(rows.every(r=>r['Test ID']===id&&r.Backlight===''));
});
test('both versions work for Bar and Foldable; incompatible selections fail before writing',()=>{
 for(const [version,scenario] of [['V09','v09a'],['V10','v10a']])for(const [form,posture] of [['Bar',''],['Foldable','Open'],['Foldable','Close']])
 assert.equal(runRows({...run,form,version,entries:[{scenario,posture,values:{'front:1':'37'}}]},defs,headers).length,1);
 for(const bad of [{...run,form:'Bar'},{...run,version:'V09'},{...run,entries:[entry('')]},{...run,entries:[entry('Close'),entry('Close')]},{...run,entries:[{...entry('Open'),values:{'front:1':'abc'}}]}])assert.throws(()=>runRows(bad,defs,headers));
});
test('additional items work in both states without altering template definitions',()=>{
 const scenario='custom:'+crypto.randomUUID();const entries=['Open','Close'].map(posture=>({scenario,posture,name:'QA custom',values:{'back_glass:1':'37.8','comments:1':'OK'}}));
 const rows=runRows({...run,entries},defs,headers);assert.equal(rows.length,2);assert.equal(rows[0][headers.indexOf('Category')],'Additional test');assert.equal(defs.length,2);
});
test('never infer Front slot or Backlight limits on historical records',()=>{
 const fields=defs.find(s=>s.version==='V10').fields;
 assert.equal(readingStatus('49',fields,'Front','').status,'unrated');
 assert.equal(readingStatus('49',fields,'Front','1').status,'over');assert.equal(readingStatus('49',fields,'Front','2').status,'within');
 assert.equal(readingStatus('35',fields,'Backlight','').status,'unrated');assert.equal(readingStatus('',fields,'Front','1').status,'unrated');
});
test('each surface displays measured / limit even when either side is unavailable',()=>{
 const row=['QA','V10','General Test','Video','43.6','0'];
 const fields=[{...defs[0].fields[0],limit:47.5},{...defs[0].fields[1],limit:47.5},{code:'back_glass',slot:1,limit:42}];
 const result=thermalReadingRow(BASE,row,[{...defs[0],fields}]);
 assert.deepEqual(result.cells.map(thermalReadingText),['43.6 / 47.5','0 / —','— / 42','— / —','— / —','— / —']);
 assert.equal(result.cells[2].status,'unrated');
 assert.equal(thermalReadingText(thermalReadingRow(BASE,row,defs).cells[0]),'43.6 / —');
});
