import assert from 'node:assert/strict'
import test from 'node:test'
import {bubbleLayout} from '../src/runtime/perch.mjs'
for(const zoom of [.25,.4,.5,.75,1,1.25,1.5,2,3]){
 test('bubble remains inside visible margins at zoom '+zoom,()=>{
  const width=Math.round(483*zoom)
  for(const body of ['default','type1','type2'])for(const side of [-1,1]){
   const l=side<0?Math.round(110*zoom):0,r=side>0?Math.round(110*zoom):0
   const style=bubbleLayout(width,[l,r,0],body)
   const parse=n=>parseFloat(style[n])
   const left=style.left==='auto'?width-parse('right')-parse('maxWidth'):parse('left')
   assert.ok(left>=l&&left+parse('maxWidth')<=width-r)
   assert.ok(parse('top')+parse('maxHeight')<=470*zoom)
  }
 })
}
