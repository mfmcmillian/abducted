const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const root=require('node:path').resolve(__dirname,'..')
const ts=require(root+'/node_modules/typescript')
const source=ts.transpileModule(fs.readFileSync(root+'/src/server/upgradeServer.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const wallet='0x'+'1'.repeat(40),urn='urn:decentraland:matic:collections-v2:0x'+'2'.repeat(40)+':0'
async function scenario({owner=false,ownershipFails=false,rewardFails=false,expired=false,restart=false,rewardArray=false,recovered=false,missingName=false,noEntity=false,disconnected=false,resumeOther=false,rewardRejected=false}={}){
 const start=1800000000000;let now=start,posts=0,sys
 const handlers={},sent=[],saved=new Map()
 if(restart||recovered)saved.set('upgrade-event-v1-test',JSON.stringify({start,lastSlot:1,blocked:true,awarded:[],pending:wallet}))
 const env={UPGRADE_CONFIG:JSON.stringify({key:'fake-test-key',urn,eventId:'test'})}
 const modules={
 '@dcl/sdk/ecs':{AvatarBase:{getOrNull:()=>missingName?null:({name:'Test Volunteer'})},engine:{getEntitiesWith:()=>noEntity?[]:[[1,{address:wallet,isGuest:false}]],addSystem:f=>sys=f},PlayerIdentityData:{},Transform:{getOrNull:()=>({position:{x:96,y:10,z:96}})}},
 '@dcl/sdk/server':{EnvVar:{get:async k=>env[k]},Storage:{get:async k=>saved.get(k),set:async(k,v)=>{saved.set(k,v);return true}}},
 '../shared/upgrade':{upgradeRoom:{onMessage:(n,f)=>handlers[n]=f,send:(n,d)=>sent.push({n,d})}},
 '../shared/crew':{drawTickets:r=>1+r,pickWeighted:(t,roll)=>Math.min(t.length-1,Math.floor(roll*t.length))},
 './kudosServer':{crewRank:async()=>0}
 }
 const context={exports:{},require:n=>modules[n],console:{log:()=>{}},Date:class extends Date { static now(){return now} },setTimeout:(f,ms)=>{if(ms===8000)f();return 1},clearTimeout:()=>{},Set,Map,Math,JSON,Number,fetch:async url=>{
  if(url.includes('/profiles/'))return {ok:true,json:async()=>({avatars:[{userId:wallet,name:'Test Volunteer'}]})}
  if(url.includes('/wearables')){if(ownershipFails)throw Error('offline');return {ok:true,json:async()=>({elements:owner||recovered?[{urn,amount:1}]:[],totalAmount:owner||recovered?1:0})}}
  posts++;if(rewardFails)throw Error('uncertain');if(rewardRejected)return {ok:false,status:400,json:async()=>({ok:false})};return {ok:true,json:async()=>({ok:true,data:rewardArray?[{id:'test-reward',status:'assigned'}]:{id:'test-reward',status:'assigned'}})}
 }}
 vm.runInNewContext(source,context);context.exports.initUpgradeServer()
 const flush=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r))}
 await flush();handlers.enter({entered:true},{from:wallet});if(resumeOther)handlers.enter({entered:true},{from:'0x'+'3'.repeat(40)});sys(2);await flush();assert.equal(posts,0)
 now=start+(expired?86400001:resumeOther?600001:300001);if(!disconnected)handlers.hello({}, {from:wallet});if(resumeOther)handlers.hello({}, {from:'0x'+'3'.repeat(40)});sys(2);await flush()
 assert.equal(posts,resumeOther?1:owner||ownershipFails||restart||recovered||disconnected?0:1)
 if(!owner&&!ownershipFails&&!restart&&!recovered&&!disconnected&&!rewardFails&&!rewardRejected){ assert.equal(sent.filter(x=>x.n==='winner').length,1); const final=sent.filter(x=>x.n==='status').at(-1).d; assert.equal(final.lastWinner,wallet); assert.equal(final.lastWinnerName,'Test Volunteer'); assert.equal(final.roster.length,0) }
 if(recovered){const ledger=JSON.parse(saved.get('upgrade-event-v1-test'));assert.equal(ledger.blocked,false);assert.equal(ledger.pending,undefined);assert.equal(ledger.lastWinner,wallet);assert.equal(ledger.start,start);assert.equal(ledger.awarded.length,1);assert.equal(sent.filter(x=>x.n==='winner').length,1)}
 if(resumeOther){const l=JSON.parse(saved.get('upgrade-event-v1-test'));assert.equal(l.blocked,false);assert.equal(l.unresolved[0].address,wallet);assert.equal(l.lastWinner,'0x'+'3'.repeat(40));assert.equal(l.pending,undefined)}
 if(rewardRejected){const l=JSON.parse(saved.get('upgrade-event-v1-test'));assert.equal(l.blocked,false);assert.equal(l.pending,undefined);assert.equal(l.unresolved[0].address,wallet);assert.equal(sent.filter(x=>x.n==='winner').length,0)}
 if(rewardFails)assert.equal(sent.filter(x=>x.n==='winner').length,0)
 now+=300000;if(!disconnected)handlers.hello({}, {from:wallet});sys(2);await flush();assert.equal(posts,resumeOther?1:owner||ownershipFails||restart||recovered||disconnected?0:1,'never issue a duplicate')
}
(async()=>{for(const args of [{},{noEntity:true},{disconnected:true},{missingName:true},{recovered:true,missingName:true},{rewardArray:true},{recovered:true},{owner:true},{ownershipFails:true},{rewardFails:true},{rewardRejected:true},{expired:true},{restart:true},{restart:true,resumeOther:true}])await scenario(args);console.log('PASS: interval, award, ownership exclusion, fail-closed ownership, uncertain delivery, continuous draws after 24 hours, restart, duplicate prevention')})().catch(e=>{console.error(e);process.exitCode=1})
