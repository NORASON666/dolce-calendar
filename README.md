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

## Optional Google Calendar preview

Enable Calendar API in your own Google Cloud project. Configure the consent screen, add yourself as a test user if required, create a Desktop app OAuth client and download its JSON outside the vault. Choose 連接 Google, select that file and authorize in your browser. Reconnect after restarting. Disconnect using the Google button. Revoke access from your Google account to remove the grant.

Google Calendar 是選用功能。請自備桌面版 OAuth JSON。新增時將「儲存位置」改為 Google 主日曆才會上傳。原有本機行程不會上傳。雲端卡片標示 G，修改、改期或確認刪除會直接寫入 Google。尚未完成真實帳號測試，請先用測試帳號。

The plugin contacts Google only for optional sign-in and calendar access. It requests calendar.events.owned and uses only the primary calendar. Credentials and remote events stay in memory. It fetches timed events every minute from roughly 90 days ago to one year ahead. No offline queue. All-day, multi-day and special event types are omitted. Recurring instances and meetings with attendees are read-only. No analytics or developer server. Google changes never create local Markdown copies.

[☕ 請我喝咖啡](https://portaly.cc/norason/support)
