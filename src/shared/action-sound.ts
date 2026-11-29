import { resolveOutputDeviceId, sanitizeOutputDeviceId, type OutputDeviceList } from "./audio-output";

/**
 * Which output an action sound should open.
 * A saved action device wins. An empty one uses the message-chime device.
 * An unplugged id falls back to the system default once the list is known.
 */
export function chooseActionOutputDevice(actionDeviceId: string, chimeDeviceId: string, list: OutputDeviceList): string {
  const preferred = sanitizeOutputDeviceId(actionDeviceId) || sanitizeOutputDeviceId(chimeDeviceId);
  return resolveOutputDeviceId(preferred, list);
}
