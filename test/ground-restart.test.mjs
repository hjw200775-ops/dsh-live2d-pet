import test from 'node:test'
import assert from 'node:assert/strict'
import {restoreGroundX} from '../src/desktop/preferences.mjs'
test('ground center has no one-pixel drift on repeated restart',()=>{
 for(const x of [-1920,0,1920])for(const width of [66,131,263,264,423]){
   const work={x,width:1920}
   const start=restoreGroundX(null,work,width)
   let left=start
   for(let i=0;i<100;i++)left=restoreGroundX(left+Math.round(width/2),work,width)
   assert.equal(left,start)
   assert.equal(restoreGroundX(x,work,width),x)
   assert.equal(restoreGroundX(x+1920,work,width),x+1920-width)
 }
})
