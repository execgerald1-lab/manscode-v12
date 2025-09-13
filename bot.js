/**
 * manscode-bot (simple code activation flow) - packaged version
 * Note: Edit ADMIN_NUMBER and POCHI_NUMBER before running.
 */

const fs = require('fs');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const path = require('path');

// ---------- CONFIG (EDIT BEFORE RUN) ----------
const ADMIN_NUMBER = '2547XXXXXXXX@c.us'; // replace with your admin whatsapp id
const POCHI_NUMBER = '07XXXXXXXX'; // your M-Pesa receiving number (display)
const BOT_NAME = 'MansCode';
const DATA_DIR = path.join(process.cwd(), 'data');
const CODES_FILE = path.join(DATA_DIR, 'codes.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
// ----------------------------------------------

// ensure data dir
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

// load codes/users
let codes = JSON.parse(fs.readFileSync(CODES_FILE, 'utf8'));
let users = {};
if (fs.existsSync(USERS_FILE)) {
  users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
} else {
  fs.writeFileSync(USERS_FILE, JSON.stringify({}, null, 2));
}

// helpers
function saveCodes(){ fs.writeFileSync(CODES_FILE, JSON.stringify(codes, null, 2)); }
function saveUsers(){ fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2)); }
function shortPhoneFromId(id){ return id.split('@')[0]; }
function findCode(codeStr){ return codes.find(c => c.code.toUpperCase() === codeStr.toUpperCase()); }
function isActive(userId){ const u = users[userId]; if(!u || !u.expiry) return false; return new Date(u.expiry) >= new Date(); }

// client with puppeteer args (helps in some environments)
const client = new Client({
  authStrategy: new LocalAuth({ clientId: 'manscode' }),
  puppeteer: { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] }
});

client.on('qr', qr => { console.log('Scan this QR:'); qrcode.generate(qr, { small: true }); });
client.on('ready', () => console.log('MansCode bot ready'));

async function sendTo(numberId, text){
  try{ await client.sendMessage(numberId, text); } catch(e){ console.error('send error', e && e.message); }
}

const introMessage = `👋 Welcome to ${BOT_NAME} — banter is law, roasts are currency 😎

Choose your path (reply option or type PAY for subscriptions):
1) Basic Banter Pack - KES 140/week
2) Banter + Games Pack - KES 40/day or KES 280/week
3) Make Money Mode - KES 350/week
4) Premium Advice - KES 100/day or KES 700/week
5) VIP Banter Club - KES 200/day or KES 1400/week

Reply with the pack number (e.g., 1) or type PAY to get payment instructions.`;

const pochiTemplate = (amount) => `🔥 To subscribe, send KES ${amount} to Pochi: ${POCHI_NUMBER}
After payment, forward the M-Pesa confirmation message (the code) here in chat.
Admin will verify and if successful you'll receive an activation code (e.g., MC-1298).
Then type: ACTIVATE <CODE> to unlock your pack.`;

client.on('message', async message => {
  try {
    const from = message.from;
    const shortPhone = shortPhoneFromId(from);
    const body = (message.body || '').trim();
    const fromIsAdmin = (from === ADMIN_NUMBER);

    if (fromIsAdmin && /^LIST_CODES$/i.test(body)) {
      const remaining = codes.filter(c => !c.used);
      const used = codes.filter(c => c.used);
      let reply = `Codes summary:\nAvailable: ${remaining.length}\nUsed: ${used.length}\n\nAvailable codes (first 30):\n`;
      reply += remaining.slice(0,30).map(c => `${c.code} (pack ${c.pack}, ${c.durationDays}d)`).join('\\n');
      await sendTo(from, reply);
      return;
    }

    if (fromIsAdmin && /^ADD_CODE\\s+/i.test(body)) {
      const parts = body.split(/\\s+/);
      const code = parts[1];
      const pack = parseInt(parts[2] || '0', 10);
      const days = parseInt(parts[3] || '7', 10);
      if (!code || !pack) return sendTo(from, 'Usage: ADD_CODE <CODE> <pack> <durationDays>');
      codes.push({ code: code.toUpperCase(), pack, durationDays: days, used: false });
      saveCodes();
      return sendTo(from, `Added code ${code} for pack ${pack} (${days} days).`);
    }

    if (fromIsAdmin && /^REVOKE_CODE\\s+/i.test(body)) {
      const parts = body.split(/\\s+/);
      const code = (parts[1] || '').toUpperCase();
      const idx = codes.findIndex(c => c.code === code);
      if (idx === -1) return sendTo(from, `Code ${code} not found.`);
      codes.splice(idx,1); saveCodes(); return sendTo(from, `Removed code ${code}.`);
    }

    if (fromIsAdmin && /^FORCE_ACTIVATE\\s+/i.test(body)) {
      const parts = body.split(/\\s+/);
      const target = parts[1];
      const days = parseInt(parts[2] || '7', 10);
      if (!target) return sendTo(from, 'Usage: FORCE_ACTIVATE <phone> <days>');
      const userId = `${target}@c.us`;
      const now = new Date();
      const expiry = new Date(now.getTime() + days*24*3600*1000);
      users[userId] = { pack: 'manual', expiry: expiry.toISOString(), activatedBy: shortPhoneFromId(from) };
      saveUsers();
      await sendTo(userId, `✅ Admin activated your pack for ${days} day(s). Expiry: ${expiry.toISOString().slice(0,10)}`);
      return sendTo(from, `Activated ${target} until ${expiry.toISOString().slice(0,10)}`);
    }

    if (/^(hi|hello|hey|start|menu)$/i.test(body)) {
      await sendTo(from, introMessage); return;
    }

    if (/^PAY$/i.test(body)) {
      let payMenu = `💸 MansCode Subscription Menu\\n\\n`;
      payMenu += `1) Basic Banter Pack - KES 140 / week\\n2) Banter + Games Pack - KES 40/day or KES 280/week\\n3) Make Money Mode - KES 350 / week\\n4) Premium Advice - KES 100/day or KES 700/week\\n5) VIP Banter Club - KES 200/day or KES 1400/week\\n\\nReply with the pack number (e.g., 1) to get payment instructions.`;
      await sendTo(from, payMenu); return;
    }

    if (/^[1-5]$/.test(body)) {
      const pick = parseInt(body,10);
      const priceMap = {1:140,2:280,3:350,4:700,5:1400};
      const p = {1:'Basic Banter Pack',2:'Banter + Games Pack',3:'Make Money Mode',4:'Premium Advice',5:'VIP Banter Club'}[pick];
      const amountText = (priceMap[pick])?`KES ${priceMap[pick]} (weekly)`:'Contact admin';
      await sendTo(from, `You picked: ${p}\\nSend ${amountText} to: ${POCHI_NUMBER}\\nAfter payment forward the M-Pesa confirmation message (the code) here. Admin will verify and give you an activation code.`);
      return;
    }

    // detect mpesa-like token
    if (message.body && message.body.trim()) {
      const tokens = message.body.split(/\\s+/);
      const candidate = tokens.find(t => t.replace(/[^A-Za-z0-9]/g,'').length>=6 && t.replace(/[^A-Za-z0-9]/g,'').length<=20);
      if (candidate) {
        await sendTo(ADMIN_NUMBER, `MPESA CODE SUBMISSION from ${shortPhone}: \\n\\n"${message.body}"\\n\\n(Verify manually on your phone)`);
        await sendTo(from, `Thanks — payment code received. Admin will verify and give you an activation code if everything checks out.`);
        return;
      }
    }

    // Activation command
    if (/^ACTIVATE\\s+/i.test(body)) {
      const parts = body.split(/\\s+/);
      const codeStr = parts[1];
      if (!codeStr) return sendTo(from, 'Usage: ACTIVATE <CODE>');
      const codeObj = findCode(codeStr);
      if (!codeObj) return sendTo(from, `❌ Code ${codeStr} not found.`);
      if (codeObj.used) return sendTo(from, `❌ Code ${codeStr} has already been used.`);
      const now = new Date();
      const expiry = new Date(now.getTime() + (codeObj.durationDays||7)*24*3600*1000);
      users[from] = { pack: codeObj.pack, expiry: expiry.toISOString(), activatedBy: 'code', code: codeObj.code };
      codeObj.used = true; saveCodes(); saveUsers();
      return sendTo(from, `✅ Activated! Pack ${codeObj.pack} unlocked until ${expiry.toISOString().slice(0,10)}. Enjoy premium MansCode vibes 😎`);
    }

    // status
    if (/^STATUS$/i.test(body)) {
      if (isActive(from)) { const u = users[from]; return sendTo(from, `✅ Active. Pack: ${u.pack}. Expires: ${u.expiry.slice(0,10)}`); }
      return sendTo(from, `⚠️ You are not currently active. To subscribe type PAY and follow the steps.`);
    }

    // default replies
    if (!isActive(from)) {
      await sendTo(from, `😂 You’re in the free zone. Want full chaos? Type PAY to subscribe or say hi to see the menu.`);
    } else {
      await sendTo(from, `🔥 You’re on the premium list. Want to see your status type STATUS. For payments or help, contact admin.`);
    }

  } catch (e) { console.error('message error', e && e.message); }
});

client.initialize();