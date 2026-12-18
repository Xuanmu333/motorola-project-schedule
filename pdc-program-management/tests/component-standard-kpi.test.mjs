import assert from 'node:assert/strict';
import test from 'node:test';
import { componentStandardKpis } from '../src/lib/component-standard.ts';

test('NA pairs are excluded without discarding other classifications for the same name', () => {
  const kpis = componentStandardKpis([{sheet:'Display', headers:['Project','Standard Name','Standard or Specail'], rows:[
    ['Demo','A','Standard'], ['Demo','A','Special'], ['Demo','A','NA'], ['Demo','B','Special'],
    ['Demo','C',' na '], ['Demo','A','Standard'], ['Only NA','D','NA'],
  ]}]);
  assert.equal(kpis.get('Demo'),33);
  assert.equal(kpis.has('Only NA'),false);
});

test('A Standard, A Special and B Special give 1/3 even if identical rows repeat', () => {
  const rows = [['Demo','A','Standard'], ['Demo','A','Special'], ['Demo','B','Special']];
  for (const sample of [rows, [...rows, rows[0]], [...rows, ...rows]]) {
    const kpis = componentStandardKpis([{ sheet:'Display', headers:['Project','Standard Name','Standard or Special'], rows:sample }]);
    assert.equal(kpis.get('Demo'),33);
  }
});

test('count distinct name and classification pairs per project across components', () => {
  const kpis = componentStandardKpis([
    {sheet:'Display', headers:['Project','Standard Name','Standard or Special'], rows:[
      ['A','Panel','Special'], ['A','Panel','Standard'], ['A','Panel ','Standard'],
      ['A','Cover','Special'], ['A','Cover','Special'], ['A','  ','Standard'],
      ['B','Panel','Special'], ['C','','Standard'],
    ]},
    {sheet:'Camera', headers:['Product Name','Standard or Specail','Standard name'], rows:[
      ['A','Standard','Panel'], ['A',' standard ','Lens'], ['B','Special','Lens'],
    ]},
    {sheet:'Battery', headers:['Project','Standard Name'], rows:[['D','Cell']]},
  ]);
  assert.equal(kpis.get('A'),50); // Standard: Panel, Lens; Special: Panel, Cover
  assert.equal(kpis.get('B'),0);
  assert.equal(kpis.has('C'),false);
  assert.equal(kpis.get('D'),0);
});
