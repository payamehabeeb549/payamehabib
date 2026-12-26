# Online admission form

This app serves the Urdu form and emails each application, including the uploaded student photo. It does not save application data or photos on disk.

## Run locally

1. Install Node.js 18 or later.
2. Open a terminal in this folder and run `npm install`.
3. Set the SMTP and destination settings listed below, then run `npm start`.
4. Open `http://127.0.0.1:3000`.

## Required environment settings

- `SMTP_HOST`: SMTP server hostname from the mailbox provider.
- `SMTP_PORT`: usually `587` (or `465` when the provider requires implicit TLS).
- `SMTP_SECURE`: set to `true` only for port 465; otherwise leave unset.
- `SMTP_USER`: SMTP login name.
- `SMTP_PASS`: SMTP app password or SMTP credential. Keep it in the hosting provider's secret/environment settings; do not put it in this folder or send it in chat.
- `ADMISSION_TO`: optional; defaults to `payamehabeeb@gmail.com`.
- `ADMISSION_FROM`: optional sender address allowed by the provider; defaults to `SMTP_USER`.

For deployment, the host must support Node.js. Set `HOST=0.0.0.0` if required by that host, set its `PORT`, and enable HTTPS before accepting real student information. The form accepts JPG, PNG, and WebP photos up to 5 MB. Submissions are sent by email and are not retained by this app.

