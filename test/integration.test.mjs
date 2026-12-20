import test from 'node:test'
import assert from 'node:assert/strict'
import {sampleCurve} from '../src/runtime/integration.mjs'
import {authoredMotion} from '../src/runtime/authored-motions.mjs'
import {follow,automaticSeat} from '../src/runtime/placement.mjs'
import {startDesktopPet} from '../src/launch-desktop.mjs'
import {fileURLToPath} from 'node:url'
test('original linear, step, inverse and unrestricted Bezier motion segments',()=>{
 assert.equal(sampleCurve([0,1,0,1,3],.5),2)
 assert.equal(sampleCurve([0,1,2,1,3],.5),1)
 assert.equal(sampleCurve([0,1,3,1,3],.5),3)
 assert.ok(Math.abs(sampleCurve([0,1,1,.1,0,.9,0,1,1],.5)-.25)<.001)
 const c=authoredMotion('nod.motion3.json').Curves[0]
 assert.equal(sampleCurve(c.Segments,.3),-6.5)
 assert.equal(sampleCurve(c.Segments,40),0)
})
test('DSH candidate passes model as one argument, leaves the launching host untouched',()=>{
 const pluginRoot=fileURLToPath(new URL('../',import.meta.url))
 const env={ELECTRON_RUN_AS_NODE:'1',DSH_R231_MODEL:'D:/a b/酱.model3.json'}
 let child
 const result=startDesktopPet({pluginRoot,configFile:'c',env,electron:'electron',spawnProcess:(exe,args,opts)=>{child={exe,args,opts};return {pid:42}}})
 assert.ok(result.started);assert.equal(child.opts.env.ELECTRON_RUN_AS_NODE,undefined)
 assert.equal(env.ELECTRON_RUN_AS_NODE,'1')
 assert.ok(child.args[0].endsWith('roam.cjs'));assert.deepEqual(child.args.slice(1),[env.DSH_R231_MODEL,'--personal'])
})
test('seat follows window height without changing the manually chosen size',()=>{
 const area={x:0,y:0,width:2560,height:1440}
 const displays=[{workArea:area,physical:{x:0,y:0},bounds:area,scaleFactor:1}]
 for(const z of [.25,.91,1,1.7,3]){
  const b={width:Math.round(263*z),height:Math.round(470*z)}
  for(const y of [117,304,460,117,0]){
   const w={id:4,x:350,y,width:1050,height:380,spans:[[350,1400]]}
   const seat=automaticSeat(w,displays,b)
   assert.equal(seat.width,b.width);assert.equal(seat.height,b.height)
   assert.ok(Math.abs(seat.y+b.height*.515-y)<=.51)
   assert.equal(follow({...b,ratio:.54,id:4},{...w,spans:[]},displays),undefined)
  }
 }
})
