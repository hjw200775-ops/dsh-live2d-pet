export const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(10+t*(-15+6*t))};
export function seatPose(t,s,w){
  const a=t*Math.PI, velocity=Math.sin(a), slow=Math.sin(.5*a);
  const kick=(phase)=>Math.sin(phase)*.64+.11*Math.sin(2*phase-.32);
  const l=kick(a),r=kick(a+.24);
  const hipL=w*(.28+.77*l+.105*slow),hipR=w*(-.28+.77*r+.105*slow);
  const tilt=w*.43*Math.sin(a-.65)+s*.17*Math.sin(.5*a);
  return {
    ParamSeat:s,ParamPelvis:tilt,
    ParamSkirtFollow:w*(.33*Math.sin(a-1.12)+.12*slow),
    ParamHipSwingL:hipL,ParamHipSwingR:hipR,
    ParamAnkleRollL:w*(.42*Math.sin(a-.56)+.16),
    ParamAnkleRollR:w*(.43*Math.sin(a+2.78)-.16),
    ParamKneeFlexL:w*(.32+.24*velocity),
    ParamKneeFlexR:w*(.32-.24*velocity),
    ParamBodyAngleZ:-tilt*1.6,ParamAngleZ:1.7*slow,
    ParamBreath:.48+.37*Math.sin(.5*a),
  };
}
export function demoPose(t){
  const s=ease((t-.4)/1.26)*ease((7.8-t)/1.26);
  return seatPose(t,s,s*ease((t-1.1)/.95)*ease((7.12-t)/.86));
}
