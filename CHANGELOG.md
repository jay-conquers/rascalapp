# Changelog

## 0.15.0

Actions, and a few desk fixes since 0.14.5. Actions stay off until you turn them on.

- Settings → Alerts has **Enable actions**. It is off on a new install and on an existing one. Turning it on shows an **Actions** tab. Turning it off stops actions and hides the tab. Hiding the tab from Settings → Tabs does not stop them.
- An action runs on an event you pick: follow, subscription, gifted sub, cheer, raid, channel points, YouTube Super Chat and memberships, a chat command, or a tip. Each action can post in chat through the bot, play a sound or a picture or a video on the alert overlay, or call an address you choose.
- Alert clips use the same controls as channel-point alerts: file, volume, length, and, for video, position and size. Sounds play on the overlay, not through the message chime.
- Test plays the current draft on the overlay under the name Test. A chat post happens only if **Allow test** is on. A webhook test sends a real request and does not post the answer in chat.
- Too many actions in one minute turns the feature off and says so under Settings → Alerts. **Turn actions off** stops them immediately.
- The next Twitch login asks for permission to read cheers. A login you already saved keeps working. Cheers keep arriving in chat either way. EventSub cheers are used for actions only after that permission is granted.
- Ko-fi and Fourthwall can notify the relay you already run. Their tokens stay on the relay, not in this window. With actions on, and the relay address and secret set under Platforms, a verified payment becomes a tip action. The same payment is ignored for 48 hours. StreamElements and Streamlabs are not available.
- YouTube's live pill shows people watching now, when you are signed in, instead of the lifetime view count.
- Settings → App can be Dark, Light, or Match system. Dark stays the default.

## 0.14.5

First public release.

- Desktop app for Twitch, YouTube, and Kick: chat, moderation, a chat bot, channel-point alerts, OBS overlays, and a headless bot you can host yourself.
- Linux x64 AppImage, unsigned Windows x64 NSIS installer, and unsigned macOS Apple Silicon (arm64) DMG. An Intel Mac build is not produced. Checksums are in `SHA256SUMS.txt`.
- macOS has the standard application menu (About, Edit, and Window), including Quit (Command+Q) and copy/paste. Linux and Windows have no application menu.
- The Windows taskbar uses the app id `app.rascal.desktop`.
- The macOS icon includes the 1024 pixel image. The window uses the system font on macOS and Windows, then Noto Sans, Liberation Sans, and DejaVu Sans.
- The message chime can play through a chosen output device. The packaged window allows a blob audio element so the chime's media-element fallback can play.
