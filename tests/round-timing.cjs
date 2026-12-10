const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),ts=require('typescript');
const {sandbox}=require('./lib/load.cjs');
// The leaderboard server's drop-rate check, run against the real source, for a stock ship and a fitted one.
const pure=sandbox(),shared={'./gameConfig':'src/shared/gameConfig.ts'};
const C=pure.load('src/shared/gameConfig.ts',shared),S=pure.load('src/shared/ship.ts',shared);
const source=fs.readFileSync('src/server/leaderboardServer.ts','utf8');
const start=source.indexOf('const roundStart ='),end=source.indexOf('/** A round handed in.',start);
assert.ok(start>0&&end>start,'timing block found');
const box={dropSeconds:C.dropSeconds};vm.runInNewContext(ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText,box);
const stock=C.STOCK,top=S.TOP_TUNE,full=C.MAX_ACTIVATIONS;
assert.equal(box.inTime(undefined,full,1000,stock),true,'a wallet the server has not seen is not judged');
assert.equal(box.inTime(0,full,5000,stock),false,'a full round of drops five seconds after arriving is refused');
assert.equal(box.inTime(0,full,183000,stock),true,'a full round after a countdown and 180 seconds stands');
assert.equal(box.inTime(0,1,0,stock),true,'a single drop needs no elapsed time');
assert.equal(box.inTime(0,10,20000,stock),true,'ten drops in twenty seconds is possible');
assert.equal(box.inTime(0,10,10000,stock),false,'ten drops in ten seconds is not');
// a fitted ship cools sooner and flies longer: it is allowed what it can do, and no more
assert.equal(box.inTime(0,10,15000,stock),false,'ten drops in fifteen seconds is too quick for a stock ship');
assert.equal(box.inTime(0,10,15000,top),true,'and possible with every part fitted');
assert.equal(box.inTime(0,10,10000,top),false,'ten drops in ten seconds is not, on any ship');
assert.equal(box.inTime(0,C.maxActivations(top),(top.roundSeconds+3)*1000,top),true,'a full round of drops on a fully fitted ship stands');
// client contract: the board is requested again until one arrives
const game=fs.readFileSync('src/client/game.ts','utf8');assert.match(game,/if \(received\) return engine\.removeSystem\(retry\)/);
console.log('PASS: round timing accepts real rounds, refuses impossible drop rates on a stock and a fitted ship, unknown wallets pass, board request retries');
