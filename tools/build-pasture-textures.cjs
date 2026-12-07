const fs=require('fs'),zlib=require('zlib');
const N=512,TAU=Math.PI*2;let seed=719;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
function crc(b){let c=0xffffffff;for(const x of b){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
function chunk(t,b){const h=Buffer.alloc(4);h.writeUInt32BE(b.length);const d=Buffer.concat([Buffer.from(t),b]),c=Buffer.alloc(4);c.writeUInt32BE(crc(d));return Buffer.concat([h,d,c])}
function image(name,pixel){const raw=Buffer.alloc((N*4+1)*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const p=pixel(x,y),i=y*(N*4+1)+1+x*4;for(let k=0;k<4;k++)raw[i+k]=Math.max(0,Math.min(255,Math.round(p[k]??255)))}const h=Buffer.alloc(13);h.writeUInt32BE(N,0);h.writeUInt32BE(N,4);h[8]=8;h[9]=6;fs.writeFileSync('images/'+name+'.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));}
const noise=(x,y)=>Math.sin(x*TAU/N*3+Math.sin(y*TAU/N*2))*Math.cos(y*TAU/N*5)+.4*Math.sin((x+y)*TAU/N*13);
image('pasture-grass',(x,y)=>{const n=noise(x,y),grain=(rnd()-.5)*28,blade=Math.pow(Math.max(0,Math.sin(x*TAU/N*73+Math.sin(y*TAU/N*7)*2)),12)*18;return[58+n*12+grain+blade,78+n*17+grain+blade,40+n*9+grain*.6]});
image('pasture-earth',(x,y)=>{const n=noise(x,y),g=(rnd()-.5)*26;return[105+n*17+g,91+n*14+g,58+n*11+g]});
image('pasture-wood',(x,y)=>{const grain=Math.sin(x*TAU/N*45+Math.sin(y*TAU/N)*1.5)*8+Math.sin(x*TAU/N*7+Math.sin(y*TAU/N*2))*14+(rnd()-.5)*12;return[103+grain,88+grain,68+grain]});
image('pasture-metal',(x,y)=>{const seam=x%128<3||y%256<3;const grain=(rnd()-.5)*12+Math.sin(y*TAU/N*111)*5;const c=seam?42:123+grain;return[c*.9,c*.97,c]});
image('pasture-energy',(x,y)=>{const streak=.5+.5*Math.sin(x*TAU/N*21+Math.sin(y*TAU/N*2));const band=.5+.5*Math.sin(y*TAU/N*7);return[110,225,255,30+streak*90+band*55]});
console.log('Generated five original 512px repeating material textures');
