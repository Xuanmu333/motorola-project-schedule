import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSe, newCohortRows} from '../scripts/lib/se-matrix.mjs';
import {readSeGenerations, readSeTables, seNumber} from '../src/lib/se-data.ts';

const block = [
  ['', 'Brand A', '', 'Brand B'], ['', '16', 'Pro', '/'],
  ['Launch Date', '25/01', '', ''], ['Weight', '0', '', '#DIV/0!'],
  ['WLC charging', 'N/A', '15 W', ''], ['Main inch', '1/1.56', '', ''],
];
const first = () => normalizeSe(block, [2024]);

test('cohort, dates, merged brands and source readings survive transformation', () => {
  const {products,metrics} = readSeTables(first());
  assert.equal(metrics.length, 3);
  assert.deepEqual(products.map(p => [p.year,p.brand,p.name,p.month]), [
    ['2025','Brand A','16','2025-01'], ['','Brand A','Pro',''],
  ]);
  assert.equal(products[0].specs.weight, '0');
  assert.equal(products[0].specs.wlc_charging, 'N/A');
  assert.equal(products[0].specs.main_inch, '1/1.56');
  assert.equal(products[1].specs.weight, undefined);
});
test('rejects incomplete cohorts, duplicates and broken references', () => {
  assert.throws(() => normalizeSe([...block,[],...block],[2024]), /cohort year/);
  assert.throws(() => normalizeSe([...block,['Weight','123']],[2024]), /Duplicate/);
  const db=first();
  db[2].push(db[2][1]);
  assert.throws(() => readSeTables(db), /specification/);
  db[2].pop(); db[2][1][0]='missing';
  assert.throws(() => readSeTables(db), /specification/);
});
test('future year adds only new records and never rewrites earlier measurements', () => {
  const before=first(), after=normalizeSe([...block,[],...block],[2024,2026]);
  const extra=newCohortRows(before,after);
  assert.deepEqual(extra.map(t=>t.length),[2,0,4,2]);
  assert.deepEqual(before.map((t,i)=>[...t,...extra[i]]),after);
  before[2][1][2]='changed';
  assert.throws(() => newCohortRows(before,after), /no overwrite/);
});
test('benchmark membership follows physical columns, not inferred names or missing slots',()=>{
  const later=structuredClone(block); later[1]=['','/','New','New B'];
  later[2]=['Launch Date','','26/02','26/03'];
  const db=normalizeSe([...block,[],...later],[2024,2026]);
  assert.deepEqual(readSeTables(db).products.map(p=>[p.name,p.group]),[['16','B'],['Pro','C'],['New','C'],['New B','D']]);
  db[3].push(db[3][2]);
  assert.throws(()=>readSeTables(db),/membership/);
});
test('same group and launch year keeps both products and rejects invalid months',()=>{
  const later=structuredClone(block);later[2][1]='25/12';
  const db=normalizeSe([...block,[],...later],[2024,2025]);
  assert.deepEqual(readSeTables(db).products.filter(p=>p.group==='B').map(p=>p.year),['2025','2025']);
  assert.deepEqual(db[0][0],['product_id','brand','model_name','launch_month']);
  db[0][1][3]='2025-13';
  assert.throws(()=>readSeTables(db),/master/);
});
test('numeric comparisons preserve zero and exclude ambiguous or mismatched units', () => {
  for(const [raw,unit,value] of [['0%','%',0],[' 12.5M ','MP',12.5],['5x','×',5],['1/1.5','in',null],['15mAh','W',null],['N/A','W',null]]) {
    assert.equal(seNumber(raw,unit),value);
  }
});

test('comparison generations follow source blocks through missing slots, repeated model names and future imports',()=>{
  const later=structuredClone(block);later[1]=['','/','Pro','New B'];
  const third=structuredClone(block);third[1]=['','New A'];
  const rows=[...block,[],...later,[],...third];
  const {products}=readSeTables(normalizeSe(rows,[2024,2025,2027]));
  const g=readSeGenerations(rows,products);
  assert.deepEqual(g.map(x=>[x.firstRow,x.lastRow,Object.keys(x.members)]),[[1,6,['B','C']],[8,13,['C','D']],[15,20,['B']]]);
  assert.deepEqual([g[0].members.C,g[1].members.C],[products[1].id,products[2].id]);
  assert.equal(g[1].members.B,undefined);
  assert.equal(readSeGenerations(rows,products.slice(0,4)).length,2);
  assert.throws(()=>readSeGenerations(block,products),/membership differ/);
});
