# Dolce Calendar

**Desktop · MIT · 繁體中文介面** — Local calendars work without an account. Google sign-in is optional and may show an unverified app warning. [Privacy](PRIVACY.md) · [Support development](https://portaly.cc/norason/support)

A rolling week inside Obsidian for desktop. Swipe horizontally, drag to reschedule, or pull the lower edge to resize. Events live in Markdown by default.

![Calendar visibility and colors with simulated Google data](sources.png)

Screenshot from Obsidian with simulated Google data · 圖中 Google 行程為模擬資料。

## Install · 桌面版安裝

Download the ZIP from [Releases](https://github.com/NORASON666/dolce-calendar/releases/tag/1.0.0), extract the dolce-calendar folder into your vault’s .obsidian/plugins/ directory, reload Obsidian and enable Dolce Calendar in Community plugins. Or use BRAT with NORASON666/dolce-calendar.

按 ⌘P 搜尋「開啟週曆」。在筆記裡執行「插入互動週曆」，移開游標或切換閱讀模式。也可以直接貼上以下區塊。

````markdown
~~~dolce-calendar
~~~
````

![Inline calendar](inline.png)

All embedded views show the same calendar. Click an empty time to create a local event. Local event notes are saved in Dolce Events. Keep the first line intact and put notes below it. Deleting a local event trashes its entire note. The interface is in Traditional Chinese.

## Planning · 排程

![Week with the planning sidebar](planner.png)

- Click the sidebar icon beside Google to show the mini month and pending Markdown tasks. Search by note or task. Drag a task onto a time slot or month date and confirm in the editor. Clicking a task starts at 10:00 on the first displayed date.
- The sidebar uses Obsidian’s index of unchecked Markdown tasks outside Dolce Events. Refresh it after editing tasks. Scheduling preserves the checkbox, creates a separate event and links to the source note for local events. Repeating the action creates another event.
- 按 Google 旁的側欄圖示開啟「月曆與待辦」。拖曳到時間格或月曆日期，確認後才儲存。點迷你月曆可跳日期，點大月曆的日期數字可開日檢視。
- 在本機行程選「關聯既有筆記」後儲存，連結會附加到行程 Markdown。重新開啟行程可跳回筆記。Google 行程不附加本機筆記連結。
- 待辦預設存成獨立的本機行程。若手動改存 Google，請先確認標題適合上傳。

![Month](month.png)

## Google Calendar

Click the sidebar icon beside Google. Under 我的日曆, toggle local Markdown, primary and secondary calendars. Click a Google color swatch to customize it locally. The reset arrow restores Google's color. Preferences are stored on this device per vault. Hiding a calendar never deletes events.

1. For your other calendars, check 多日曆 before connecting. For shared and subscribed calendars, also check 共用與訂閱. Reconnect to change permissions. Existing subscriptions with readable event details can be displayed. Free/busy-only calendars are excluded.
2. Only the primary calendar starts enabled for a new multi-calendar account. Select additional calendars in the sidebar. Use the refresh icon to pick up new subscriptions.
3. Shared calendars are read-only in Dolce even if Google allows edits. New events can be saved to enabled calendars you own. Moving an existing editable Google event also allows hidden owned calendars and shows the destination after a successful move. Local Markdown remains available.

按 Google 旁的側欄按鈕，在「我的日曆」勾選本機、主日曆與其他日曆。點色點可以改配色，點還原箭頭即可恢復 Google 原色。切換顯示和改色只影響本機，週曆、月曆與筆記內嵌檢視共用同一份偏好。

若要看學校行事曆或臺灣節日，請先在 Google 日曆加入該日曆。登入前勾選「共用與訂閱」，再到側欄勾選要顯示的項目。已登入舊版的帳號需中斷後重新授權。只提供忙碌狀態的日曆不會列出。

If Google shows an unverified app warning, cancel sign-in and continue locally until verification is complete. A single private event was created, rescheduled, read back and deleted on a test account. Other users can configure their own desktop OAuth client.

1. Open Settings → Dolce Calendar. Read the [privacy notice](PRIVACY.md) before connecting. Uncheck the remember option for a session-only connection.
2. Select 連接 Google 日曆 and complete authorization in the browser on the same computer. For direct sign-in with your own desktop OAuth client, expand 進階 instead.
3. Check the Google event count in the calendar. Create a test event with Google Calendar as its destination. Confirm the time in Google Calendar before testing changes or deletion.

Google 共用登入可能顯示未驗證警告。若看到警告，建議取消並先使用本機行事曆。請先閱讀[隱私說明](PRIVACY.md)。在「設定 → Dolce Calendar」按「連接 Google 日曆」，用同一台電腦的瀏覽器授權。預設新增本機行程，選「Google Calendar」才會上傳。全天與跨日行程顯示在日期列。多人會議、重複行程及非本人主辦的行程唯讀。

The plugin refreshes the enabled calendars every minute, roughly 90 days back and one year ahead. Special event types are omitted. No offline queue. After a network error, check Google before retrying. Disconnect in settings and revoke the grant in your Google account.

[Report an issue](https://github.com/NORASON666/dolce-calendar/issues) · [☕ 請我喝咖啡](https://portaly.cc/norason/support)

## Move an existing Google event · 移動既有行程

Open an editable event and select a different Google calendar at the top. Check who can access that calendar before confirming. Dolce uses Google’s [Events.move](https://developers.google.com/workspace/calendar/api/v3/reference/events/move) to change the organizer. Save other edits separately first. Recurring events, meetings with guests and shared calendars remain read-only. Tested with simulated events.

點開自己的單次 Google 行程，在最上方「Google 日曆」選擇目的地，核對來源與目的地後按「確認移動」。目的日曆的共用者可能看見行程。若同時要修改標題或時間，請先儲存修改，再重新開啟並移動。

![Move preview with simulated events](move.png)
