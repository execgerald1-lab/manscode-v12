MansCode packaged bot
---------------------
Files in this package:
- bot.js       : main bot code (EDIT ADMIN_NUMBER & POCHI_NUMBER)
- data/codes.json : 200 activation codes pre-generated (unused)
- data/users.json : created/updated by bot to track active users

Quick start on Android (Termux) or Linux VPS:
1) Download and extract this package on the device you will run the bot.
2) Edit bot.js: set ADMIN_NUMBER (format: 2547XXXXXXXX@c.us) and POCHI_NUMBER (07XXXXXXXX).
3) Install Node.js and required packages: `npm install`
4) Run: `node bot.js` and scan the QR with the WhatsApp account you want to run the bot from.
5) Keep the session alive (use pm2 or nohup) while bot runs.

Note: This package does NOT run automatically in the background here. You must run it on your device.
