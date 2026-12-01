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

The first time built-in speech is turned on, the app downloads the official Piper 2023.11.14-2 archive for this computer into the app data folder, checks its sha256, and unpacks it. Voices come from the rhasspy/piper-voices list. Search, filter by language or quality, preview, and delete them there. Use a voice file is for a `.onnx` you already have. Slider values already saved stay until Reset to voice defaults.

New installs use built-in speech. If an external service was already chosen, the TTS tab offers a one-time switch.

Thank-you lines are each off until selected. Each line has its own wording and Twitch, YouTube, and Kick switches. A YouTube membership is not a new subscriber. The live chat feed does not include a free new-subscriber event, so that line is not read. A channel-point reward can be set to Read with TTS so the viewer's text input is spoken. The same step is available on an action.

## Thank-you lines

Turn on thank-you lines to read a follow, subscription, raid, cheer, channel-point redeem, or Super Chat. A minimum of 0 reads every cheer or Super Chat. Gifted subs from the same person within a few seconds are one line. A YouTube membership is not read. The subscriber's message is optional.

## Shoutout clips

Twitch's clip list returns a page address and a preview image. It does not return a video file. The overlay will not invent a media address from the preview image, so a shoutout clip is not played. A line is played only when a response includes an `https` address whose path ends in `.mp4` or `.webm`.
