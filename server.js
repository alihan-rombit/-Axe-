const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http, { maxHttpBufferSize: 1e9 });
const fs = require('fs');

const DB_PATH = 'database.json';
let db = { users: {}, messages: [] };
if (fs.existsSync(DB_PATH)) { try { db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } catch(e) {} }
const save = () => fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));

app.use(express.static('public'));

io.on('connection', (socket) => {
    socket.on('auth', ({ type, u, p }) => {
        u = u.trim();
        if (type === 'reg' && !db.users[u]) db.users[u] = { p, role: (u === 'alihan_rombit' ? 'super_admin' : 'user') };
        if (!db.users[u] || db.users[u].p !== p) return socket.emit('err', 'Ошибка');
        socket.username = u;
        socket.emit('auth-ok', { u, role: db.users[u].role });
        socket.emit('history', db.messages);
    });
    socket.on('msg', (m) => {
        const msg = { ...m, id: 'm' + Date.now(), time: new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) };
        db.messages.push(msg); save(); io.emit('msg', msg);
    });
    socket.on('del-msg', id => {
        db.messages = db.messages.filter(m => m.id !== id);
        save(); io.emit('msg-deleted', id);
    });
    socket.on('signal', d => {
        d.from = socket.username;
        socket.broadcast.emit('signal', d);
    });
});
http.listen(3000, () => console.log('Axe Ultra: Final Fix Active'));