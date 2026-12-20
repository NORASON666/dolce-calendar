# Dolce Calendar 0.3.0 preview · Privacy and data use

Dolce Calendar stores local events as Markdown files under Dolce Events in the current vault. Your own sync and backup settings apply. Removing the plugin leaves these files in place.

Google Calendar is optional. When enabled, the plugin uses the Google Calendar calendar.events.owned permission to read, create, update and delete events. This scope covers calendars you own. Dolce uses only the primary calendar. Sign-in opens your browser and returns through a temporary loopback listener on your computer. This build exchanges credentials directly with Google. No shared sign-in server is active.

Event responses are processed in memory to display the calendar. Editing a Google event sends the title and times to Google. Confirming Google deletion removes the remote event. Local Markdown bodies are never sent to Google by the plugin. Embedded calendars display the same Google events as the main view. Take care when sharing screens or exporting notes.

Credentials and tokens stay in memory by default. If you opt in on supported Obsidian versions, the client credentials and refresh token are saved in Obsidian Secret Storage for this vault on this device. Other plugins with access to that storage may read them. Disconnect before uninstalling to clear the stored connection. Remove the original JSON separately and [revoke access at Google](https://myaccount.google.com/connections). Disconnecting does not delete calendar events.

No advertising, analytics, sale of data or use for model training. Google user data is used only to provide calendar features, subject to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including Limited Use requirements.

Contact Norason through [project issues](https://github.com/NORASON666/dolce-calendar/issues). Do not post credentials, authorization links, calendar data or private notes.
