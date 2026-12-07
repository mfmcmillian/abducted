const fs=require('fs'),assert=require('node:assert/strict');
const sdk=fs.readFileSync('node_modules/@dcl/sdk/network/events/implementation.js','utf8');
assert.match(sdk,/sender === AUTH_SERVER_PEER_ID/);assert.match(sdk,/cb\(payload\);/);
const client=fs.readFileSync('src/client/cargo.ts','utf8');
assert.ok(!client.includes('context?.from'),'Room client callbacks have no context; SDK authenticates sender');
for(const event of ['cargoState','penState','cowLaunched'])assert.ok(client.includes("onMessage('"+event+"', (data) =>"));
console.log('PASS: cargo callbacks follow installed SDK authenticated client-message contract');
