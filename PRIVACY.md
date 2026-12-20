# Dolce Calendar 0.4.0 preview · Privacy and data use

Dolce Calendar stores local events as Markdown files under Dolce Events in the current vault. Your own sync and backup settings apply. Removing the plugin leaves these files in place.

Google Calendar is optional. When enabled, the plugin uses the Google Calendar calendar.events.owned permission to read, create, update and delete events. This scope covers calendars you own. The primary calendar is enabled by default. Optional multi-calendar sign-in requests calendar.calendarlist.readonly to list calendars. Only calendars you own can be selected. Names, colors and selections are kept in memory. Sign-in opens your browser and returns through a temporary loopback listener on your computer. Shared sign-in sends authorization codes, PKCE verifiers and refresh tokens over HTTPS through the developer’s Cloudflare Worker at dolce-calendar-auth.norason-dolce.workers.dev. It exchanges them with Google and relays access and refresh tokens to the plugin. Worker code does not persist or log credentials. Cloudflare processes network metadata and the service uses the request IP for rate limiting. Anyone with access to an access token may exercise its granted permissions. Advanced mode with your own desktop OAuth client exchanges credentials directly with Google.

Event responses are processed in memory to display the calendar. Editing a Google event sends the title and times to Google. Confirming Google deletion removes the remote event. Opening the sidebar reads local notes with unchecked tasks. It does not send these notes to Google. If you explicitly save a scheduled task to Google, its event title, initially copied from the task text, and times are sent to Google. Embedded calendars display the same Google events as the main view. Take care when sharing screens or exporting notes.

Shared sign-in preselects the remember option on supported Obsidian versions. Uncheck it before authorizing for memory-only use. If enabled, the client ID, refresh token and any custom client secret are saved in Obsidian Secret Storage for this vault on this device. Other plugins with access to that storage may read them. Disconnect before uninstalling to clear the stored connection. Remove the original JSON separately and [revoke access at Google](https://myaccount.google.com/connections). Disconnecting does not delete calendar events.

No advertising, analytics, sale of data or use for model training. Google user data is used only to provide calendar features, subject to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including Limited Use requirements.

Contact Norason through [project issues](https://github.com/NORASON666/dolce-calendar/issues). Do not post credentials, authorization links, calendar data or private notes.

## 中文摘要

共用登入透過開發者設於 Cloudflare 的授權服務交換授權碼、驗證碼及權杖。服務程式不記錄或保存憑證，會依 IP 限制請求頻率。日曆內容由外掛直接向 Google 讀寫。進階模式可使用自己的桌面版用戶端直接向 Google 授權。支援的版本預設勾選記住共用連線，可在授權前取消。其他外掛可能讀取 Obsidian Secret Storage。解除安裝前請先中斷連線，並到 Google 帳號撤銷授權。

多日曆會額外要求讀取日曆清單，用於顯示你擁有的日曆及配色。側欄讀取有未完成待辦的本機筆記。拖曳排程不改寫原筆記。若手動將儲存位置改成 Google，會上傳行程標題（預填待辦文字）及時間。
