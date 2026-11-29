/**
 * Redeem sounds do not choose an output. The alert overlay plays a plain
 * audio element and never sets a sink, so viewers hear that page's default.
 * An action sound uses the same device, then the system default if that play
 * fails. Both are the empty device id. The message-chime device is not used.
 */
export const ACTION_SOUND_DEVICE = "";
