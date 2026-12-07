import { writeFileSync } from 'node:fs'
import { MeshBuf, buildGlb, emissiveMaterial } from './glb.mjs'
const grass=new MeshBuf('Grass',0), circles=new MeshBuf('FlattenedCrop',1), fence=new MeshBuf('Fence',2), lamps=new MeshBuf('FenceCaps',3)
let seed=4271; const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function box(m,x,y,z,w,h,d){const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;m.quad([a,y,c],[a,t,c],[b,t,c],[b,y,c],[0,0,-1]);m.quad([b,y,e],[b,t,e],[a,t,e],[a,y,e],[0,0,1]);m.quad([a,y,e],[a,t,e],[a,t,c],[a,y,c],[-1,0,0]);m.quad([b,y,c],[b,t,c],[b,t,e],[b,y,e],[1,0,0]);m.quad([a,t,c],[a,t,e],[b,t,e],[b,t,c],[0,1,0])}
for(let i=0;i<1100;i++){const x=(rand()-.5)*43,z=(rand()-.5)*43,h=.12+rand()*.25,w=.08+rand()*.1;grass.quad([x-w,0,z],[x-w*.2,h,z],[x+w*.2,h,z],[x+w,0,z],[0,0,1],true)}
for(const [x,z,r] of [[-11,7,4.5],[10,-8,5.2],[8,11,3.5]]){circles.annulus(x,z,r-.45,r,.05,80);circles.annulus(x,z,r*.5-.2,r*.5,.055,64);circles.annulus(x+r+1.6,z,0,.9,.05,32)}
for(let side=0;side<4;side++)for(let i=0;i<=11;i++){const a=-22+i*4,x=side<2?a:(side===2?-22:22),z=side<2?(side===0?-22:22):a;box(fence,x,0,z,.22,1.15,.22);box(lamps,x,1.15,z,.26,.12,.26);if(i<11){if(side<2)box(fence,x+2,.55,z,4,.12,.12);else box(fence,x,.55,z+2,.12,.12,4)}}
const mats=[{name:'Grass',pbrMetallicRoughness:{baseColorFactor:[.13,.23,.16,1],roughnessFactor:1},doubleSided:true},{name:'Crop',pbrMetallicRoughness:{baseColorFactor:[.29,.34,.18,1],roughnessFactor:1},emissiveFactor:[.035,.045,.012]},{name:'Fence',pbrMetallicRoughness:{baseColorFactor:[.16,.12,.085,1],roughnessFactor:1}},emissiveMaterial('Caps',[.35,.85,.65],1.4)]
writeFileSync('models/pasture-detail.glb',buildGlb([grass,circles,fence,lamps],mats))
const ring=new MeshBuf('Ring',0);ring.annulus(0,0,.94,1,0,64);writeFileSync('models/beam-ring.glb',buildGlb([ring],[emissiveMaterial('Beam',[.3,.9,1],2)]))
console.log('Pasture detail:',[grass,circles,fence,lamps].reduce((n,m)=>n+m.triCount,0),'triangles')
