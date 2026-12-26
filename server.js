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
let waiting = [];

function sendOnline() {
  io.emit('online', io.engine.clientsCount);
}

function leave(socket) {
  waiting = waiting.filter(s => s.id !== socket.id);
  if (socket.partner) {
    socket.partner.emit('left');
    socket.partner.partner = null;
    socket.partner = null;
  }
}

// দুজনের চাওয়া আর পরিচয় দুদিক থেকেই মিলতে হবে
function match(a, b) {
  const ok = (x, y) =>
    (x.wCountry === 'any' || x.wCountry === y.country) &&
    (x.wGender === 'any' || x.wGender === y.gender) &&
    (x.wLang === 'any' || x.wLang === y.lang);
  return ok(a, b) && ok(b, a);
}

const str = v => (typeof v === 'string' && v.length <= 60 ? v : 'any');

io.on('connection', socket => {
  socket.partner = null;
  socket.premium = false; // পেমেন্ট সিস্টেম যোগ করলে এটা true হবে
  sendOnline();

  socket.on('find', data => {
    data = data || {};
    leave(socket);

    socket.country = str(data.country);
    socket.gender = str(data.gender);
    socket.lang = str(data.lang);
    socket.wCountry = str(data.wCountry);
    socket.wLang = str(data.wLang);
    socket.wGender = str(data.wGender);

    // ছেলে/মেয়ে আলাদা করে বাছা শুধু পেইডদের জন্য
    if (socket.wGender !== 'any' && !socket.premium) {
      socket.wGender = 'any';
      socket.emit('premium');
    }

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
