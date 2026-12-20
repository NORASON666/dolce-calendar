# Contributing to Dolce Calendar

Please report issues with the plugin version, operating system, Obsidian version, selected view and steps to reproduce. Use fictional events. Remove account details, note content and credentials from screenshots.

Run these checks from the project root before opening a pull request.

```sh
node --check main.js
node calendar-test.cjs
TZ=Asia/Taipei node range-test.cjs
```

For interface changes, test light and dark mode in a disposable desktop vault. Copy main.js, manifest.json and styles.css into .obsidian/plugins/dolce-calendar/ and reload. Check the calendar tab and an embedded calendar. Use simulated Google data for tests. Never commit vault settings or OAuth files.
