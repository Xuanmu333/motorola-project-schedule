import assert from 'node:assert/strict';
import test from 'node:test';
import {projectDemandRows, RESOURCE_ARCHIVED_PROJECT} from '../src/lib/resource-model.ts';

test('project demand preserves sources, ordering, zeros, and separate department totals', () => {
  const row=(project, fn, fte, source, group='pdiii', period='2026-12')=>({project,function:fn,fte,source,group,period});
  const data={projects:['A'],allocations:[
    row('A','ME',0.25),row('A','BB',1),row('A','ME',0.25,'roadmap'),row('A','BB',0,'other'),
    row(RESOURCE_ARCHIVED_PROJECT,'BB',1),row('Unlisted','ME',3),row('X','ME',7,undefined,'pdiv'),row('Y','ME',4,undefined,'pdiii','2026-11'),
  ]};
  const rows=projectDemandRows(data,'pdiii','2026-12');
  assert.deepEqual(rows.map(r=>[r.project,r.total,[...r.byFunction]]),[
    ['A',1.5,[['ME',0.5],['BB',1]]],[RESOURCE_ARCHIVED_PROJECT,1,[['BB',1]]],['A',0,[['BB',0]]],['Unlisted',3,[['ME',3]]],
  ]);
  assert.equal(new Set(rows.map(row=>row.key)).size,4);
  assert.deepEqual(projectDemandRows(data,'pdiii','2027-01'),[]);
});
