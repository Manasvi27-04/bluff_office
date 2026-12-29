const express = require('express');
const app = express();
const server = require('http').createServer(app);
const io = require('socket.io')(server);

app.use(express.static('public'));

const rooms = {};
const ROUNDS = 10;
const BLUFF_TIME = 90000; // 90 sec mein jawab
const VOTE_TIME = 60000; // 60 sec mein vote

// har category se ek sawaal aayega. null = masti round
const categories = [
  [ // Bachpan games
    ['Ludo comes from the old Indian game ___', 'pachisi'],
    ['Chess began in India as ___', 'chaturanga'],
    ['Before he was called Mario, he was known as ___', 'jumpman'],
    ["Pac-Man's shape was inspired by a ___ with a slice missing", 'pizza'],
    ['Nintendo started by making ___', 'playing cards']
  ],
  [ // Ghumna
    ["Jaipur's Hawa Mahal has ___ small windows", '953'],
    ['Majuli river island is on the ___ river', 'brahmaputra'],
    ['The living root bridges are famous in the state of ___', 'meghalaya'],
    ["India's floating post office is on ___ Lake", 'dal'],
    ['Lonar Lake was formed by a ___', 'meteorite']
  ],
  [ // Bollywood
    ["India's first talkie film was ___", 'alam ara'],
    ["In Sholay, Basanti's horse is named ___", 'dhanno'],
    ["In 3 Idiots, Rancho's real name is Phunsukh ___", 'wangdu'],
    ["Munna Bhai's sidekick is called ___", 'circuit'],
    ['The alien in Koi... Mil Gaya is ___', 'jadoo']
  ],
  [ // Maths
    ['A googol is 1 followed by ___ zeros', '100'],
    ["Ramanujan's famous taxi number is ___", '1729'],
    ['With ___ people, two likely share a birthday', '23'],
    ['All numbers on a roulette wheel add up to ___', '666']
  ],
  [ // Office aur fun facts
    ['The first webcam was made to watch a ___', 'coffee pot'],
    ['The first computer mouse was made of ___', 'wood'],
    ['In email, CC stands for ___', 'carbon copy'],
    ['An octopus has ___ hearts', '3'],
    ['Wombat poop is shaped like a ___', 'cube'],
    ['A group of crows is called a ___', 'murder']
  ],
  [ // Hostel
    ['Hostel mein raat 2 baje sabse zyada kya hota hai? ___', null],
    ['Mess ke khaane ka asli naam hona chahiye ___', null],
    ['Roommate ki sabse ajeeb aadat: ___', null],
    ['Warden ne pakda toh humne kaha ___', null],
    ['Hostel mein sabse pehle gayab hota hai ___', null]
  ],
  [ // College
    ['Attendance ke liye sabse bada bahana: ___', null],
    ['Exam se ek raat pehle hum ___', null],
    ['Last bench par asli kaam hota hai ___', null],
    ['Viva mein kuch na aaye toh bolo ___', null],
    ['Group project mein ek banda bas ___', null],
    ['College canteen ka udhaar ___', null]
  ],
  [ // Trips
    ['College trip par woh ek dost hamesha ___', null],
    ['Goa trip cancel hua kyunki ___', null],
    ['Trip ki bus mein sabse pehle ___', null],
    ['Trip ki 500 photos mein se post hoti hai ___', null],
    ['Budget trip ka matlab hai ___', null]
  ],
  [ // Bachpan yaadein
    ['Gali cricket ka sabse ajeeb rule: ___', null],
    ['Mummy ka sabse famous dialogue: ___', null],
    ['Homework na karne ka bahana: ___', null],
    ['Chhupan chhupai mein best jagah thi ___', null]
  ],
  [ // Office masti
    ['Office meeting mein main actually ___', null],
    ['"5 minute mein aaya" ka matlab hai ___', null],
    ['Boss ke "quick call" ke baad ___', null],
    ['Work from home mein camera band karke hum ___', null],
    ['Salary aate hi sabse pehle ___', null]
  ]
];

const mix = list => [...list].sort(() => Math.random() - 0.5);
const pickQuestions = () => mix(categories.map(c => mix(c)[0]));
const teamsOf = room => [...new Set(Object.values(room.players).map(p => p.team))];

function sendPlayers(code) {
  const room = rooms[code];
  const teams = teamsOf(room);
  const board = teams.length > 1
    ? teams.map(t => ({ name: 'Team ' + t, score: room.teamScores[t] || 0 }))
    : Object.values(room.players).map(p => ({ name: p.name, score: p.score }));
  board.sort((a, b) => b.score - a.score); // leader sabse upar
  const list = board.map(x => x.name + ': ' + x.score);
  if (room.phase === 'reveal' && room.round === ROUNDS - 1 && board.length) {
    const winners = board.filter(x => x.score === board[0].score).map(x => x.name);
    list.unshift('🏆 Winner: ' + winners.join(', '));
  }
  io.to(code).emit('players', list);
}

// koi jawab na de toh bhi game aage badhe
function startTimer(code, ms, next) {
  const room = rooms[code];
  clearTimeout(room.timer);
  room.timer = setTimeout(() => next(code, true), ms);
}

function checkBluffs(code, timeUp) {
  const room = rooms[code];
  const ids = Object.keys(room.players);
  if (room.phase !== 'bluff' || (!timeUp && !ids.every(id => room.bluffs[id]))) return;
  room.phase = 'vote';
  startTimer(code, VOTE_TIME, checkVotes);
  const answer = room.qs[room.round][1];
  const teams = teamsOf(room);
  room.source = {};
  room.options = {};
  teams.forEach((team, i) => {
    // ring: pichhli team ke jawab milte hain
    const source = teams[(i - 1 + teams.length) % teams.length];
    room.source[team] = source;
    let fakes = [...new Set(ids.filter(id => room.players[id].team === source).map(id => room.bluffs[id]).filter(Boolean))];
    if (teams.length > 1) fakes = mix(fakes).slice(0, 3);
    room.options[team] = [...new Set([...fakes, answer])].filter(Boolean).sort();
  });
  ids.forEach(id => {
    const list = room.options[room.players[id].team];
    io.to(id).emit('options', list.map(text => ({ text, mine: list.length > 1 && room.bluffs[id] === text })));
  });
}

function checkVotes(code, timeUp) {
  const room = rooms[code];
  const ids = Object.keys(room.players);
  if (room.phase !== 'vote' || (!timeUp && !ids.every(id => room.votes[id]))) return;
  room.phase = 'reveal';
  clearTimeout(room.timer);
  const answer = room.qs[room.round][1];
  ids.forEach(voter => {
    const choice = room.votes[voter];
    if (!choice) return; // vote nahi diya
    const team = room.players[voter].team;
    const source = room.source[team];
    const size = ids.filter(id => room.players[id].team === team).length;
    const share = Math.round(500 / size); // badi team ko extra faayda nahi
    const add = t => (room.teamScores[t] = (room.teamScores[t] || 0) + share);
    if (choice === answer) {
      room.players[voter].score += 1000;
      add(team);
    } else {
      const authors = ids.filter(id => room.bluffs[id] === choice && room.players[id].team === source);
      authors.forEach(id => (room.players[id].score += 500));
      if (authors.length) add(source);
    }
  });
  const results = ids.map(id => {
    const text = room.bluffs[id];
    const votes = Object.values(room.votes).filter(v => v === text).length;
    return room.players[id].name + ': ' + (text || '-') + ' (' + votes + ' vote)';
  });
  sendPlayers(code);
  io.to(code).emit('reveal', { answer, results, last: room.round === ROUNDS - 1 });
}

io.on('connection', socket => {
  let room, code;

  socket.on('join', data => {
    if (room || !data || !data.name || !data.code) return;
    const key = String(data.code).trim().toUpperCase(); // abc aur ABC same room
    const old = rooms[key];
    if (old && (old.phase === 'bluff' || old.phase === 'vote'))
      return socket.emit('message', 'Round chal raha hai, thodi der mein join karo.');
    code = key;
    if (!old) rooms[code] = { players: {}, bluffs: {}, votes: {}, teamScores: {}, round: -1, phase: 'lobby' };
    room = rooms[code];
    const team = String(data.team || '').trim().toLowerCase() || 'office';
    room.players[socket.id] = { name: data.name, team, score: 0 };
    socket.join(code);
    socket.emit('message', 'Joined!');
    sendPlayers(code);
  });

  socket.on('start', () => {
    if (!room || (room.phase !== 'lobby' && room.phase !== 'reveal')) return;
    room.round++;
    if (room.round === ROUNDS) {
      room.round = 0;
      room.teamScores = {};
      Object.values(room.players).forEach(p => (p.score = 0));
      sendPlayers(code);
    }
    if (room.round === 0) room.qs = pickQuestions();
    room.bluffs = {};
    room.votes = {};
    room.phase = 'bluff';
    io.to(code).emit('question', room.qs[room.round][0]);
    startTimer(code, BLUFF_TIME, checkBluffs);
  });

  socket.on('bluff', text => {
    if (!room || room.phase !== 'bluff') return;
    const bluff = String(text || '').trim().toLowerCase();
    if (!bluff) return socket.emit('message', 'Kuch likho.');
    if (bluff === room.qs[room.round][1]) return socket.emit('message', 'Yeh sahi answer hai! Fake likho.');
    room.bluffs[socket.id] = bluff;
    socket.emit('message', 'Sent! Waiting...');
    checkBluffs(code);
  });

  socket.on('vote', choice => {
    if (!room || room.phase !== 'vote' || room.votes[socket.id]) return;
    const list = room.options[room.players[socket.id].team];
    if (!list.includes(choice) || (list.length > 1 && room.bluffs[socket.id] === choice)) return;
    room.votes[socket.id] = choice;
    socket.emit('message', 'Vote saved! Waiting...');
    checkVotes(code);
  });

  socket.on('disconnect', () => {
    if (!room) return;
    delete room.players[socket.id];
    delete room.bluffs[socket.id];
    delete room.votes[socket.id];
    if (!Object.keys(room.players).length) {
      clearTimeout(room.timer);
      return delete rooms[code];
    }
    sendPlayers(code);
    checkBluffs(code);
    checkVotes(code);
  });
});

server.listen(process.env.PORT || 3000, () => console.log('http://localhost:3000'));
