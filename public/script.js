const socket = io();
let me = null, pc = null, localStream = null, screenStream = null;
let mediaRec = null, chunks = [];

function auth(t) {
    const u = document.getElementById('u').value, p = document.getElementById('p').value;
    if(u && p) socket.emit('auth', { type: t, u, p });
}

socket.on('auth-ok', d => { 
    me = d; 
    document.getElementById('auth-scr').style.display='none'; 
    document.getElementById('app').style.display='flex'; 
});

// ПРАВИЛЬНОЕ ЗАВЕРШЕНИЕ (БЕЗ ВЫЛЕТА)
function endCall() {
    if (pc) { pc.close(); pc = null; }
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    if (screenStream) { screenStream.getTracks().forEach(t => t.stop()); screenStream = null; }
    
    document.getElementById('call-ui').style.display = 'none';
    document.getElementById('remote-video').srcObject = null;
    socket.emit('signal', { type: 'hangup' });
}

// PIP (СВОРАЧИВАНИЕ) - Теперь работает всегда
async function minimizeCall() {
    const video = document.getElementById('remote-video');
    try {
        if (document.pictureInPictureElement) {
            await document.exitPictureInPicture();
        } else {
            await video.requestPictureInPicture();
        }
    } catch (e) { alert("Чтобы свернуть, нужно чтобы видео-поток был активен."); }
}

function initPC() {
    pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    
    pc.ontrack = e => {
        const video = document.getElementById('remote-video');
        video.srcObject = e.streams[0];
        // Скрываем заглушку, если пошло видео
        document.querySelector('.video-placeholder').style.opacity = '0';
    };

    pc.onicecandidate = e => e.candidate && socket.emit('signal', { ice: e.candidate });

    pc.onnegotiationneeded = async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('signal', { sdp: pc.localDescription });
    };
}

async function startCall() {
    document.getElementById('call-ui').style.display = 'flex';
    document.querySelector('.video-placeholder').style.opacity = '1';
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    initPC();
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
}

// ДЕМОНСТРАЦИЯ ДЛЯ ВСЕХ
async function toggleScreen() {
    if (!screenStream) {
        screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const track = screenStream.getVideoTracks()[0];
        pc.addTrack(track, screenStream);
        document.getElementById('screen-btn').style.background = '#28a745';
        track.onended = () => toggleScreen();
    } else {
        screenStream.getTracks().forEach(t => t.stop());
        screenStream = null;
        document.getElementById('screen-btn').style.background = 'var(--glass)';
        // Принудительно уведомляем других об окончании
        socket.emit('signal', { type: 'screen-off' });
    }
}

// СООБЩЕНИЯ И ФАЙЛЫ
function sendText() {
    const i = document.getElementById('m-in');
    if (!i.value) return;
    socket.emit('msg', { u: me.u, text: i.value });
    i.value = '';
}

function sendFile(file) {
    const r = new FileReader(); r.readAsDataURL(file);
    r.onload = () => {
        let type = file.type.startsWith('image/') ? 'image' : (file.type.startsWith('video/') ? 'video' : 'file');
        socket.emit('msg', { u: me.u, type, data: r.result, name: file.name });
    };
}

function render(m) {
    const d = document.createElement('div');
    d.className = `msg ${m.u === me.u ? 'own' : 'other'}`;
    d.id = m.id;
    d.oncontextmenu = (e) => { e.preventDefault(); if(confirm("Удалить?")) socket.emit('del-msg', m.id); };
    
    let html = `<span>${m.text || ''}</span>`;
    if(m.type === 'voice') html = `<audio src="${m.data}" controls style="filter:invert(1); height:30px;"></audio>`;
    if(m.type === 'image') html = `<img src="${m.data}" style="max-width:250px; border-radius:10px;">`;
    if(m.type === 'file') html = `<a href="${m.data}" download="${m.name}" style="color:#fff;">📄 ${m.name}</a>`;

    d.innerHTML = `<small style="opacity:0.4; font-size:10px;">@${m.u}</small><br>${html}`;
    document.getElementById('chat').appendChild(d);
    document.getElementById('chat').scrollTop = 99999;
}

// СИГНАЛЫ (ПРИЕМ ЗВОНКА ВРУЧНУЮ)
socket.on('signal', async d => {
    if (d.type === 'hangup') return endCall();
    if (d.type === 'screen-off') document.querySelector('.video-placeholder').style.opacity = '1';

    if (d.sdp && d.sdp.type === 'offer') {
        if (confirm(`Axe Call: Принять звонок от ${d.from}?`)) {
            document.getElementById('call-ui').style.display = 'flex';
            localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if(!pc) initPC();
            localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
            await pc.setRemoteDescription(new RTCSessionDescription(d.sdp));
            const a = await pc.createAnswer();
            await pc.setLocalDescription(a);
            socket.emit('signal', { sdp: pc.localDescription });
        }
    } else if (d.sdp) {
        if(pc) await pc.setRemoteDescription(new RTCSessionDescription(d.sdp));
    } else if (d.ice && pc) {
        await pc.addIceCandidate(new RTCIceCandidate(d.ice));
    }
});

socket.on('msg', render);
socket.on('history', h => h.forEach(render));
socket.on('msg-deleted', id => document.getElementById(id)?.remove());