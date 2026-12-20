# Dolce Calendar 0.5.1 preview · Privacy and data use

Dolce Calendar stores local events as Markdown files under Dolce Events in the current vault. Your own sync and backup settings apply. Removing the plugin leaves these files in place.

Google Calendar is optional. When enabled, the plugin uses the Google Calendar calendar.events.owned permission to read, create, update and delete events. This scope covers calendars you own. The primary calendar is enabled by default. Optional multi-calendar sign-in requests calendar.calendarlist.readonly to list calendars. The separate shared-calendar option requests calendar.events.readonly for calendars you can read. Shared calendars can only be viewed in Dolce. Visibility and color overrides are saved in Obsidian local storage for this vault using hashed identifiers in multi-calendar mode. Primary-only mode shares one primary preference per vault. These preferences remain after disconnect. Calendar names are not stored in these preferences. Sign-in opens your browser and returns through a temporary loopback listener on your computer. Shared sign-in sends authorization codes, PKCE verifiers and refresh tokens over HTTPS through the developer’s Cloudflare Worker at dolce-calendar-auth.norason-dolce.workers.dev. It exchanges them with Google and relays access and refresh tokens to the plugin. Worker code does not persist or log credentials. Cloudflare processes network metadata and the service uses the request IP for rate limiting. Anyone with access to an access token may exercise its granted permissions. Advanced mode with your own desktop OAuth client exchanges credentials directly with Google.

Event responses are processed in memory to display the calendar. Editing a Google event sends the title and times to Google. Confirming Google deletion removes the remote event. Opening the sidebar reads local notes with unchecked tasks. It does not send these notes to Google. If you explicitly save a scheduled task to Google, its event title, initially copied from the task text, and times are sent to Google. Embedded calendars display the same Google events as the main view. Take care when sharing screens or exporting notes.

Shared sign-in preselects the remember option on supported Obsidian versions. Uncheck it before authorizing for memory-only use. If enabled, the client ID, refresh token and any custom client secret are saved in Obsidian Secret Storage for this vault on this device. Other plugins with access to that storage may read them. Disconnect before uninstalling to clear the stored connection. Remove the original JSON separately and [revoke access at Google](https://myaccount.google.com/connections). Disconnecting does not delete calendar events.

No advertising, analytics, sale of data or use for model training. Google user data is used only to provide calendar features, subject to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including Limited Use requirements.

Contact Norason through [project issues](https://github.com/NORASON666/dolce-calendar/issues). Do not post credentials, authorization links, calendar data or private notes.

## 中文摘要

共用登入透過開發者設於 Cloudflare 的授權服務交換授權碼、驗證碼及權杖。服務程式不記錄或保存憑證，會依 IP 限制請求頻率。日曆內容由外掛直接向 Google 讀寫。進階模式可使用自己的桌面版用戶端直接向 Google 授權。支援的版本預設勾選記住共用連線，可在授權前取消。其他外掛可能讀取 Obsidian Secret Storage。解除安裝前請先中斷連線，並到 Google 帳號撤銷授權。

多日曆會額外要求讀取日曆清單，勾選共用與訂閱時，會額外要求唯讀行程權限。顯示偏好與配色保存在本機儲存庫設定，中斷後保留。多日曆以雜湊識別碼區分，單一主日曆模式使用此儲存庫共用的偏好。側欄讀取有未完成待辦的本機筆記。拖曳排程不改寫原筆記。若手動將儲存位置改成 Google，會上傳行程標題（預填待辦文字）及時間。

Moving an event sends the destination calendar ID to Google and changes the organizer. People who have access to the destination calendar may see the event.
