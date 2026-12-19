// The sandbox has an opaque origin, so outbound recording controls use '*'.
// Keep that exception here. No project data or arbitrary command is sent.
export const RECORDING_COMMANDS = Object.freeze(['record-start', 'record-stop', 'record-play']);

export function sendRecordingCommand(target, type, data = null) {
  if (!RECORDING_COMMANDS.includes(type)) throw new TypeError(`Unknown preview command: ${type}`);
  if (!target) return false;
  target.postMessage({ type, data: type === 'record-play' ? data : null }, '*');
  return true;
}

export function isRecordingStateMessage(event, target, editorOrigin) {
  return !!target && event.source === target &&
    (event.origin === editorOrigin || event.origin === 'null') &&
    event.data?.type === 'record-state';
}
