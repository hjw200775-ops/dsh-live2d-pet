import test from 'node:test';
import assert from 'node:assert/strict';
import {windowContact,footContact,swing} from '../src/runtime/a12.mjs';

test('attach a calibrated seat to a moving edge across displays and zoom levels',()=>{
  const anchor={x:.48,y:.54};
  for(const scale of [.5,1,1.25,2]){
    const bounds={left:-1900,top:-80,width:500*scale,height:800*scale};
    for(const edge of [{x:-1100,y:200},{x:500,y:250}]){
      const {dx,dy}=windowContact(bounds,anchor,edge);
      assert.equal(bounds.left+dx+bounds.width*anchor.x,edge.x);
      assert.equal(bounds.top+dy+bounds.height*anchor.y,edge.y);
      bounds.left+=dx; bounds.top+=dy;
      assert.deepEqual(windowContact(bounds,anchor,edge),{dx:0,dy:0});
    }
  }
  assert.throws(()=>windowContact({},{},{}),RangeError);
});
test('lowest sole point follows positive-up Cubism space',()=>{
  assert.deepEqual(footContact([0,0,-.1,-.8,.1,-.7],{CanvasOriginX:50,CanvasOriginY:100,
    PixelsPerUnit:100,CanvasWidth:100,CanvasHeight:200}),{x:.4,y:.9});
});
test('swing stays in range and has opposite phases',()=>{
  for(let n=0;n<3600;n++){
    const p=swing(n/60);
    assert(p.kneeL>=0&&p.kneeL<=1&&p.kneeR>=0&&p.kneeR<=1);
    assert(Math.abs(p.kneeL+p.kneeR-.7)<1e-9);
    assert.equal(p.pitchL,-p.pitchR);
  }
});
