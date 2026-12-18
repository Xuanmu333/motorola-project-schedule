import assert from 'node:assert/strict';
import test from 'node:test';
import { cancelledRoadmapProjects, splitRoadmapCellProjects, visibleRoadmapCellProjects } from '../src/lib/roadmap-projects.ts';

test('Roadmap retains crossed-out names; downstream views hide only fully cancelled projects', () => {
  const cell = 'Corsair_27\n~~Corsair mmw_27~~\n~~Horizon_27~~';
  assert.deepEqual(splitRoadmapCellProjects(cell), ['Corsair_27','Corsair mmw_27','Horizon_27']);
  assert.deepEqual(visibleRoadmapCellProjects(cell), ['Corsair_27']);
  const cells = {999:{jul:cell,aug:'Horizon_27'}};
  assert.deepEqual([...cancelledRoadmapProjects(cells)], ['corsair mmw_27']);
  cells[999].jul = 'Corsair_27\nCorsair mmw_27';
  assert.equal(cancelledRoadmapProjects(cells).size, 0);
});
