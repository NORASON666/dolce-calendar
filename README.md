# Dolce Calendar

A rolling week inside Obsidian for desktop. Swipe horizontally, drag to reschedule, or pull the lower edge to resize. Events live in Markdown by default.

![Dolce week](week.png)

## Install · 桌面版安裝

Download the ZIP from [Releases](https://github.com/NORASON666/dolce-calendar/releases/tag/0.3.3), extract the dolce-calendar folder into your vault’s .obsidian/plugins/ directory, reload Obsidian and enable Dolce Calendar in Community plugins. Or use BRAT with NORASON666/dolce-calendar.

按 ⌘P 搜尋「開啟週曆」。在筆記裡執行「插入互動週曆」，移開游標或切換閱讀模式。也可以直接貼上以下區塊。

````markdown
~~~dolce-calendar
~~~
````

![Inline calendar](inline.png)

All embedded views show the same calendar. Click an empty time to create a local event. Local event notes are saved in Dolce Events. Keep the first line intact and put notes below it. Deleting a local event trashes its entire note. The interface is in Traditional Chinese.

## Google Calendar · 0.3.3 preview

Google sign-in is in testing. Only accounts added to the Google OAuth test audience can use shared sign-in. The public service has passed connectivity checks. A complete live sign-in and two-way sync through the service are still awaiting verification. Use a test account and a disposable event.

1. Open Settings → Dolce Calendar. Read the [privacy notice](PRIVACY.md) before connecting. Uncheck the remember option for a session-only connection.
2. Select 連接 Google 日曆 and complete authorization in the browser on the same computer. For direct sign-in with your own desktop OAuth client, expand 進階 instead.
3. Check the Google event count in the calendar. Create a test event with Google 主日曆 as its destination. Confirm the time in Google Calendar before testing changes or deletion.

Google 共用登入目前僅限已加入測試名單的帳號。請先閱讀[隱私說明](PRIVACY.md)。在「設定 → Dolce Calendar」按「連接 Google 日曆」，用同一台電腦的瀏覽器授權。預設新增本機行程，選「Google 主日曆」才會上傳。全天與跨日行程顯示在日期列。多人會議、重複行程及非本人主辦的行程唯讀。

The plugin refreshes the primary calendar every minute, roughly 90 days back and one year ahead. Special event types are omitted. No offline queue. After a network error, check Google before retrying. Disconnect in settings and revoke the grant in your Google account.

[Report an issue](https://github.com/NORASON666/dolce-calendar/issues) · [☕ 請我喝咖啡](https://portaly.cc/norason/support)
