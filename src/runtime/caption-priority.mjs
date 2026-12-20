export function captionBlocked(speech,mode){
 return speech?.showBubbles===false||speech?.busy===true||!!speech?.text||
   speech?.mouth>0||mode==='thinking'||mode==='answering'||mode==='error';
}

// Only the current contact loses its line. Its pose keeps playing, and a
// later contact can still select a new line after the normal cooldown.
export function syncCaptionPriority(model,speech,mode){
 model.captionBlocked=captionBlocked(speech,mode);
 if(model.captionBlocked&&model.lastTap)model.lastTap.quiet=true;
}
