import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('installer keeps unrelated timers and does not duplicate the ten-minute trigger or adopt a mismatched table',()=>{
  const timers=['processPendingDecks','syncWeeklyWorkbooks','retryProgramSlides','unrelated'].map(name=>({getHandlerFunction:()=>name,getUniqueId:()=>name}));
  let sheet,header,saved,created=0;
  const props={getProperty:()=>saved,setProperty:(_,v)=>saved=v};
  const ctx=vm.createContext({
    WEEKLY_CONFIG:{database:'db'},syncSavedProject(){},
    PropertiesService:{getUserProperties:()=>props},
    LockService:{getUserLock:()=>({waitLock(){},tryLock:()=>true,releaseLock(){}})},
    SpreadsheetApp:{flush(){},openById:()=>({getSheetByName:()=>sheet,insertSheet:()=>sheet={
      appendRow:h=>header=h,getRange:()=>({getValues:()=>[header]}),getDataRange:()=>({getValues:()=>[header]})
    }})},
    ScriptApp:{getProjectTriggers:()=>timers.slice(),deleteTrigger:t=>timers.splice(timers.indexOf(t),1),
      newTrigger:name=>({timeBased:()=>({everyMinutes:n=>({create:()=>{assert.equal(n,10);const id=String(++created);const timer={getHandlerFunction:()=>name,getUniqueId:()=>id};timers.push(timer);return timer;}})})})}
  });
  vm.runInContext(readFileSync(new URL('DeckQueue.gs',import.meta.url),'utf8'),ctx);
  sheet={getRange:()=>({getValues:()=>[header]}),getDataRange:()=>({getValues:()=>[header]})};header=['project_id','requested_at'];
  ctx.processPendingDecks({triggerUid:'processPendingDecks'});ctx.installDeckQueue();ctx.installDeckQueue();
  assert.equal(created,1);
  assert.deepEqual(timers.map(t=>t.getHandlerFunction()),['unrelated','processPendingDecks']);
  header=['other'];assert.throws(()=>ctx.installDeckQueue(),/schema/);
});

test('coalesces snapshot rows, keeps in-flight saves, and retries failed projects independently',()=>{
  const header=['project_id','requested_at'], rows=[header,['A','1'],['B','2'],['A','3']];
  const calls=[];let fail=true,locked=false,cursor;
  const ctx=vm.createContext({
    WEEKLY_CONFIG:{database:'db'},
    LockService:{getUserLock:()=>({tryLock:()=>!locked,releaseLock(){}})},
    PropertiesService:{getScriptProperties:()=>({getProperty:()=>cursor,setProperty:(_,v)=>cursor=v})},
    SpreadsheetApp:{openById:()=>({getSheetByName:()=>({
      getDataRange:()=>({getValues:()=>rows.slice()}),deleteRows:(at,n)=>rows.splice(at-1,n)
    })})},
    syncSavedProject:id=>{calls.push(id);if(fail && id==='A')rows.push(['A','4']);if(fail && id==='B')throw Error();return 'synced';},
  });
  vm.runInContext(readFileSync(new URL('DeckQueue.gs',import.meta.url),'utf8'),ctx);
  assert.throws(()=>ctx.processPendingDecks(),/remain pending/);
  assert.deepEqual(calls,['A','B']);assert.deepEqual(rows,[header,['B','2'],['A','4']]);
  locked=true;ctx.processPendingDecks();assert.equal(calls.length,2);
  locked=false;fail=false;ctx.processPendingDecks();assert.deepEqual(rows,[header]);
  ctx.processPendingDecks();assert.deepEqual(calls,['A','B','A','B']);
});
