const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

// ---- Filter ----
const badWords = new Set([
  'fuck', 'fucking', 'fucker', 'motherfucker', 'bitch', 'asshole', 'dick', 'pussy',
  'porn', 'sex', 'sexy', 'nude', 'nudes', 'boobs', 'slut', 'whore',
  'chutiya', 'madarchod', 'bhenchod', 'behenchod', 'bhosdike', 'randi', 'gandu', 'lund',
  'bokachoda', 'khanki', 'magi', 'chudi', 'chodon', 'banchod',
  'বোকাচোদা', 'খানকি', 'মাগি', 'মাগী', 'চোদা', 'চুদি', 'বানচোদ', 'গান্ডু',
  'चूतिया', 'मादरचोद', 'भेनचोद', 'रंडी', 'गांडू'
].map(w => w.normalize('NFC')));

function clean(text) {
  return text
    .normalize('NFC')
    .replace(/(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|in|net|org|me|io)\b\S*/gi, '[link removed]')
    .replace(/\+?\p{Nd}(?:[\s-]?\p{Nd}){9,}/gu, '[number removed]')
    .replace(/[\p{L}\p{M}]+/gu, word => {
      const w = word.toLowerCase();
      const short = w.replace(/(.)\1{2,}/gu, '$1');
      return badWords.has(w) || badWords.has(short) ? '***' : word;
    });
}

// ---- Chat ----
const baseOnline = 968;
let waiting = [];

function sendOnline() {
  io.emit('online', baseOnline + io.engine.clientsCount);
}

function leave(socket) {
  waiting = waiting.filter(s => s.id !== socket.id);
  if (socket.partner) {
    socket.partner.emit('left');
    socket.partner.partner = null;
    socket.partner = null;
  }
}

function match(a, b) {
  const ok = (x, y) =>
    (x.lang === 'any' || x.lang === y.myLang) &&
    (x.country === 'any' || x.country === y.myCountry);
  return ok(a, b) && ok(b, a);
}

io.on('connection', socket => {
  socket.partner = null;
  sendOnline();

  socket.on('find', data => {
    const { lang, country, myLang, myCountry } = data || {};
    leave(socket);
    Object.assign(socket, { lang, country, myLang, myCountry });
    const idx = waiting.findIndex(w => match(socket, w));
    if (idx >= 0) {
      const other = waiting.splice(idx, 1)[0];
      socket.partner = other;
      other.partner = socket;
      socket.emit('matched');
      other.emit('matched');
    } else {
      waiting.push(socket);
      socket.emit('waiting');
    }
  });

  socket.on('msg', text => {
    if (socket.partner && typeof text === 'string') {
      const safe = clean(text.slice(0, 500));
      socket.partner.emit('msg', safe);
      socket.emit('sent', safe);
    }
  });

  socket.on('disconnect', () => {
    leave(socket);
    setTimeout(sendOnline, 100);
  });
});

server.listen(process.env.PORT || 3000, () => console.log('Server running'));
