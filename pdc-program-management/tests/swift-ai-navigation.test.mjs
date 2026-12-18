import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as integrations from '../src/lib/page-integrations.ts';
import { ACCESS_PAGES, pageIdFromPath, showsSwiftAiDrawer } from '../src/lib/access-pages.ts';
import { NAV_GROUPS, resolveNav } from '../src/lib/nav.ts';
import { workspaceFromRows } from '../src/lib/tpm-workspace.ts';

test('the attachment URL replaces only the old Swift AI default', () => {
  const legacy='https://work.lenovo.com/site/sites/4c251af05250837b29cf981d20cb77158075d20e5255b6699b872545b764ce42';
  assert.equal(integrations.swiftIntegration.url,'https://swiftai.lenovo.com/');
  assert.equal(integrations.resolvedIntegrationUrl('swift-ai',legacy),integrations.swiftIntegration.url);
  assert.equal(integrations.resolvedIntegrationUrl('other',legacy),legacy);
  assert.equal(integrations.resolvedIntegrationUrl('swift-ai','https://custom.example/'),'https://custom.example/');
});
test('company sign-in support is scoped to Swift AI on exact Lenovo origins', () => {
  const {swiftIntegration: swift, usesLenovoSignIn} = integrations;
  assert.equal(usesLenovoSignIn(swift), true);
  for (const url of ['https://replacement.example/', 'https://swiftai.lenovo.com.example/', 'https://swiftai.lenovo.com:8443/', 'https://work.lenovo.com.example/', 'https://work.lenovo.com:8443/']) {
    assert.equal(usesLenovoSignIn({...swift, url}), false);
  }
  assert.equal(usesLenovoSignIn({...swift, id: 'other'}), false);
});

const topNav = readFileSync(new URL('../src/components/TopNav.tsx', import.meta.url), 'utf8');
const landing = readFileSync(new URL('../public/pdc-landing.html', import.meta.url), 'utf8');

test('Swift AI covers Database and Function, except the TPM workspace itself', () => {
  for (const group of NAV_GROUPS) {
    for (const { path } of group.items) {
      assert.equal(showsSwiftAiDrawer(path), group.key !== 'toolbox' && path !== '/function/tpm', path);
    }
  }
  for (const page of ACCESS_PAGES) {
    const path = page.path.split('?')[0];
    assert.equal(showsSwiftAiDrawer(path), ['Database', 'Function'].includes(page.group) && path !== '/function/tpm', path);
  }
  for (const path of ['/component/memory', '/weekly-report', '/function/tpm/review-assistant']) {
    assert.equal(showsSwiftAiDrawer(path), true, path);
  }
  for (const path of ['/', '/login', '/admin', '/ai-assistant', '/function/tpm/']) assert.equal(showsSwiftAiDrawer(path), false, path);
});

test('retired pages are absent from both menus, requests and old TPM shortcuts', () => {
  for (const path of ['/topic-sharing', '/fupan', '/toolbox/process', '/toolbox/template', '/toolbox/checklist',
    '/toolbox/guidance', '/toolbox/big-rule', '/toolbox/others', '/toolbox/test']) {
    assert.equal(resolveNav(path).groupKey, null);
    assert.equal(pageIdFromPath(path), null);
    assert.equal(landing.includes(path), false);
    assert.equal(landing.includes("'" + path.slice(1).replace('/', '-') + "'"), false);
    assert.deepEqual(workspaceFromRows([['old', 'daily', 'Old', path]], [['me', 'old', 'TRUE']], 'me'), {links: [], pins: []});
  }
});

test('Swift AI opens the same embedded PDC page from desktop, mobile, and landing navigation', () => {
  const links = [...topNav.matchAll(/href="\/ai-assistant"/g)]
    .map((match) => topNav.slice(match.index, match.index + 160));
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.match(link, /target="_blank"/);
    assert.match(link, /rel="noopener noreferrer"/);
  }
  assert.match(landing, /ai\.target = '_blank';/);
  assert.match(landing, /ai\.href = '\/ai-assistant';/);
  assert.match(landing, /ai\.rel = 'noopener noreferrer';/);
});
