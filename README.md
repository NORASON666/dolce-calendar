# Dolce Calendar

A rolling week inside Obsidian for desktop. Swipe horizontally, drag to reschedule, or pull the lower edge to resize. Events live in Markdown by default.

![Dolce week](week.png)

## Install · 桌面版安裝

Download the ZIP from [Releases](https://github.com/NORASON666/dolce-calendar/releases/latest), extract the dolce-calendar folder into your vault’s .obsidian/plugins/ directory, reload Obsidian and enable Dolce Calendar in Community plugins. Or use BRAT with NORASON666/dolce-calendar.

按 ⌘P 搜尋「開啟週曆」。在筆記裡執行「插入互動週曆」，移開游標或切換閱讀模式。也可以直接貼上以下區塊。

````markdown
~~~dolce-calendar
~~~
````

![Inline calendar](inline.png)

All embedded views show the same calendar. Click an empty time to create a local event. Local event notes are saved in Dolce Events. Keep the first line intact and put notes below it. Deleting a local event trashes its entire note. The interface is in Traditional Chinese.

## Google Calendar · 0.3.0 preview

[Download 0.3.0](https://github.com/NORASON666/dolce-calendar/releases/tag/0.3.0). This preview requires your own OAuth desktop client. The shared sign-in service is disabled. Test with a separate calendar account before using real events.

1. Enable the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) in your own project. Configure the OAuth audience and add your account as a test user if needed.
2. Create a [Desktop app client](https://console.cloud.google.com/auth/clients). Keep the downloaded JSON outside the vault.
3. Open Settings → Dolce Calendar. Import the file, optionally select 記住此裝置的連線, and approve access in the browser on the same computer.
4. Create an event and choose Google 主日曆 under 儲存位置. Changes and confirmed deletions go directly to your primary Google calendar. Local notes stay local.

在設定中匯入自己的桌面版 OAuth JSON，再到同一台電腦的瀏覽器授權。預設新增本機行程，選「Google 主日曆」才會上傳。全天與跨日行程顯示在日期列，最後一天包含當日。跨日請用編輯視窗改期。多人會議、重複行程、部分特殊時間與非本人主辦的行程唯讀。尚未以真實帳號驗收。

The plugin refreshes roughly 90 days back and one year ahead every minute while connected. Special event types are omitted. Recurring instances, attendee meetings and events spanning a timezone offset change are read-only. No offline queue. After a network error, check Google before retrying. Disconnect in settings and revoke the grant in your Google account.

[Privacy and data use](PRIVACY.md) · [Report an issue](https://github.com/NORASON666/dolce-calendar/issues) · [☕ 請我喝咖啡](https://portaly.cc/norason/support)
