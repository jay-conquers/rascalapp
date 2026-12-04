# Speech

The TTS tab has two modes.

**Built-in** speaks with a Piper program and a `.onnx` voice on this computer. If that program is missing, espeak is used. **External service** uses an external TTS service over HTTP.

## One overlay

Add one OBS browser source: `http://127.0.0.1:4777/overlay`. That page plays chat, alerts, speech audio, and the speech text card. OBS keeps that source's fader. Do not add a second browser source for speech, redeem alerts, or Sound Timers. Set those levels with the sliders in the app.

`/overlay/chat` and `/overlay/alerts` still work if a source already uses them. `/overlay/tts` is an optional extra page. It is not required.

### Speech volume

The TTS tab slider **Overlay speech volume** is the built-in speech level on `/overlay`. Gain is added on top of that slider, then the page clamps the level. Leave the output device empty and speech plays only through the overlay. If an output device is selected, that device also plays the line at full level. The overlay slider does not change the device.

Redeem sounds, redeem videos that have audio, and action sounds share the **Alert volume** slider on Channel points and on Actions. 100% keeps each reward or action at its own level. Sound Timers have their own slider. The chat chime stays in the app and is not on the overlay. Shoutout clips are not played on the overlay.

### Text card

With no card image and the placement left as it is, the speech line is the same plain white text near the top as before. Upload a card image to put the line on your own art. Remove image clears the art. Reset card clears the art and puts the line back where it started. The font file can be a `.ttf`, `.otf`, or `.woff2` on this computer. Leave it empty to use the system font. Text size, color, align, where the card sits, and where the words sit on the image are on the TTS tab. **Save built-in voice** writes the fields you changed. An empty Piper program, voice file, speaker, or font that you did not clear is left as it was.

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
