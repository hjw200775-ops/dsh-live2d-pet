import {HEAD_PAT_TIMING as timing} from './head-pat.mjs';
const cap=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));

// Client pixels match the fixed 483 x 720 stage. Count turns at extrema,
// not pointer packets. Once lifted the existing grab solver owns the press.
export function headGesture(start,offset=0){
 let kind='pending',extreme=0,direction=0,lastTurn=-Infinity,turns=0,travel=0;
 let x=0,y=0,rubUntil=0,ended=false,upAt,downAt;
 function sample(now,dx=x,dy=y){
   if(ended||kind==='drag'||kind==='cancel')return kind;
   x=dx;y=dy;
   // Positive Y strokes press into the crown. Never reinterpret them as
   // a lift, even after moving outside the opaque part of the sprite.
   if(y<=-7)upAt??=now;
   if(y>-4)upAt=undefined;
   if(y>=6)downAt??=now;
   if(y<3)downAt=undefined;
   if(y<=-16||now-upAt>=130)return kind='drag';
   if(Math.abs(x)>65||Math.abs(offset+x)>Math.max(64,Math.abs(offset)+18)||y>58)return kind='cancel';
   if(upAt!=null)return kind;
   if(!direction&&Math.abs(x)>=7){
     direction=Math.sign(x);extreme=x;kind='stroke';
   }else if(direction){
     if(direction*(x-extreme)>0)extreme=x;
     if(direction*(extreme-x)>=9){
       const quick=now-lastTurn<=220;
       turns=quick?turns+1:1;
       travel=quick?travel+Math.abs(extreme):Math.abs(extreme);
       if(turns>=2&&travel>=22)rubUntil=now+330;
       lastTurn=now;direction=-direction;extreme=x;
     }
     kind=now<rubUntil?'rub':'stroke';
   }else if(now-downAt>=165||now-start>=timing.thresholdMs)kind='hold';
   return kind;
 }
 return {
   sample,get x(){return x},get pressure(){return cap(y/22)},start,
   end(now,cancel=false){
     if(!ended){
       sample(now);
       if(cancel)kind='cancel';
       else if(kind==='pending')kind=upAt!=null||downAt!=null?'cancel':'tap';
       ended=true;
     }
     return kind;
   }
 };
}

// Different time constants keep the eyes responsive while shoulders,
// centre of gravity and the tips of the hair lag behind the contact.
export function caress(){
 let current,tap=-Infinity;
 const m={};
 function smooth(key,target,rate,dt){
   const old=m[key]||0;
   const value=old+(target-old)*(1-Math.exp(-rate*dt));
   return m[key]=Math.abs(value)<.0001?0:value;
 }
 return {
   begin(g){current=g;tap=-Infinity},
   end(now,cancel=false){
     if(!current)return;
     const kind=current.end(now,cancel);
     if(kind==='tap')tap=now;
     current=null;
     return kind;
   },
   step(now,dt){
     const kind=current?.sample(now),age=now-(current?.start??now);
     const contact=kind==='hold'||kind==='stroke'||kind==='rub';
     const pulse=cap(1-(now-tap)/340),rub=kind==='rub';
     const nuzzle=cap((age-timing.thresholdMs)/850);
     const aim=!contact?0:kind==='hold'?nuzzle*.76:cap(current.x/21,-1,1);
     const weight=smooth('weight',contact?1:0,contact?10:7.6,dt);
     smooth('tap',pulse,23,dt);
     smooth('blink',Number(now-tap<105),34,dt);
     smooth('rub',+rub,rub?5:12,dt);
     // A brief surprised peek when quick reversals first register, then
     // settle into a smile. Avoid toggling the eyelids on every reversal.
     const peek=rub?.7*Math.max(0,1-m.rub**3):0;
     smooth('close',contact?(kind==='hold'?.58+.39*nuzzle:.98-peek):0,contact?14:7.5,dt);
     smooth('warm',contact?cap(.38+age/3200):0,6,dt);
     const side=smooth('side',aim,contact?(rub?10:15):8,dt);
     const body=smooth('body',side,7,dt);
     smooth('hair',aim-side*.55,22,dt);
     smooth('pressure',contact?current.pressure:0,12,dt);
     smooth('load',weight*(.78+.22*m.pressure)+.38*m.tap,8,dt);
     smooth('balance',body,6,dt);
     return m;
   }
 };
}

export function respond(p,m,seat,speaking){
 const {weight:w,tap,blink,side:x,body,load,rub,warm,close,balance}=m;
 if(!w&&!tap&&!blink&&!warm&&!load&&!balance&&!x&&!body&&!rub&&!close)return;
 const add=(id,v)=>{p['Param'+id]=(p['Param'+id]||0)+v};
 const mix=(id,target,k)=>{
   const key='Param'+id;
   p[key]=(p[key]||0)*(1-k)+k*target;
 };
 for(const s of ['L','R']){
   const eye='ParamEye'+s+'Open';
   p[eye]=cap((p[eye]??1)*(1-close)*(1-blink));
   mix('Eye'+s+'Smile',.85,close);
   mix('Brow'+s+'Y',-.24+.66*rub,close);add('Brow'+s+'Y',tap*.52);
   add('KneeFlex'+s,(1-seat)*load*.085);
   add('LiftArm'+s,(1-seat)*load*.055);
 }
 if(!speaking)mix('MouthForm',.85,cap(.84*w+.42*tap));
 if(!speaking)mix('MouthOpenY',.06+.32*rub,cap(w+tap));
 mix('Cheek',.76,warm);
 mix('EyeBallX',x*.52,cap(w+tap));
 mix('EyeBallY',.66,cap(.52*w+tap));
 add('AngleX',x*6);add('AngleY',4*tap-6*w-2*rub-4*m.pressure);
 add('AngleZ',-x*8+tap*3);
 add('BodyAngleZ',-body*(seat?2.6:4.1));
 add('Pelvis',-balance*.17*(1-seat));
 add('SkirtFollow',balance*.11*(1-seat));
}

