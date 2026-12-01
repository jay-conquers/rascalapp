# Speech

The TTS tab has two modes.

**Built-in** speaks with a Piper program and a `.onnx` voice on this computer. If that program is missing, espeak is used. **External service** keeps talking to a tts-queue address and does not change that service.

## One overlay

Add `http://127.0.0.1:4777/overlay` in OBS. That page plays chat, alerts, speech audio, and the speech text card. `/overlay/tts` is an optional extra page. It is not required.

Set the text card font to a `.ttf`, `.otf`, or `.woff2` file on this computer. Leave it empty to use the system font.

## An existing Piper voice

Set the Piper program path and the `.onnx` file. The speaker list is the names in that file's `speaker_id_map`. These values are sent to Piper as its own flags:

- `length_scale` (default 1.15)
- `noise_scale` (default 0.3)
- `noise_w` (default 0.3)
- `sentence_silence` (default 0.3)

The app does not download Piper or the voice. Point the settings at copies you already have.

## Thank-you lines

Turn on thank-you lines to read a follow, subscription, raid, cheer, channel-point redeem, or Super Chat. Gifted subs from the same person within a few seconds are one line. A new YouTube member is read only while that channel is live. The subscriber's message is optional.

## Shoutout clips

Twitch's clip list returns a page address and a preview image. It does not return a video file. The overlay will not invent a media address from the preview image, so a shoutout clip is not played. A line is played only when a response includes an `https` address whose path ends in `.mp4` or `.webm`.
