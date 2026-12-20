# Ministry of Writing

[Читать по-русски](README.ru.md) · Reply to voice messages with a video of your answer being typed.

[Open Ministry of Writing](https://ministry.ktibr.ru/?lang=en)

![The evolution of writing](public/evolution.png)

**Preserving the achievements of civilization since the fourth millennium BCE.**

Your voice message has been received. A written response will follow, complete with mandatory viewing of the typing process.

Create an MP4 of fingers typing your reply, with sound and an optional ministry stamp. Everything is generated on your device, with no text uploads. The interface supports English, Russian, Spanish and French.

Choose a character or ready-made scene, build your own in the editor and share scenarios as JSON. You can even have a cat type to the sound of a hammer drill — try the [example scenario](examples/cat-drill.json). Install the PWA for offline use once its resources are saved, then export your replies as videos.

Video export is MP4, up to 60 seconds, with sound when AAC is supported. Scenario JSON is limited to 32 steps and 128 KiB. PWA installation requires HTTPS or localhost.

The [guide in Russian](docs/guide.md) covers scenes, sound, installation and phone testing. See [SOUNDS.md](SOUNDS.md) for audio sources and licenses.

Warm thanks to Gordey ([@lgordey](https://github.com/lgordey)) for the wonderful idea and open source work! This project grew from [typing-reply](https://github.com/lgordey/typing-reply). Visit the [original site](https://pleasejusttext.me), too.

On https://ministry.ktibr.ru/ only, Yandex Metrica (115233450) starts after opt-in and records page views and the video_created goal after successful generation. Yandex receives IP and browser technical data and may use cookies. Webvisor and click maps are disabled. Text, scenarios and files are not sent. Use **Analytics settings** in the footer to withdraw consent for future collection. The app works without consent.

## For developers

You need Node.js 24 and a modern browser with WebCodecs. Run these commands in the project directory.

```sh
npm ci
npm test
npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

After starting the server, open the local address shown in the terminal. Press Ctrl+C to stop the server.

The live site updates automatically from Forgejo `main` after checks and a production build. If the check after switching releases fails, the previous release is restored automatically. GitHub is a public copy. Pushing there does not deploy the site.

For a PWA update, save your scenario and download your video, close other app tabs, then confirm **Update**. If an older version remains open, reconnect, reopen the app and accept the update when offered.

Licensed under [MIT](LICENSE).
