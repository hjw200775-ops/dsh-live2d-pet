export function resolve(mode, count, dialogue, resumed) {
  if (mode !== 'error') {
    return mode;
  }
  
  if (count > 0 && dialogue === 'answering') {
    return 'answering';
  }
  
  if (count === 0) {
    return resumed && dialogue !== 'error' ? 'idle' : 'error';
  }
  
  return 'thinking';
}
