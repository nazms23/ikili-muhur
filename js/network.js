// Zero-Cost Multiplayer Transport Layer:
// 1) Online WebRTC P2P via PeerJS (no paid server, public STUN NAT traversal)
// 2) Same-Browser Dual-Tab P2P via BroadcastChannel (works offline too!)
// 3) Single-Keyboard Local Co-op

const PEER_PREFIX = 'ikilimuhur-coop-tr26-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' }
];

export class NetworkManager {
  constructor() {
    this.mode = 'none'; // 'webrtc-host' | 'webrtc-client' | 'tab-host' | 'tab-client' | 'local-dual'
    this.role = 'p1';   // 'p1' | 'p2' | 'both'
    this.roomCode = '';
    this.peer = null;
    this.conn = null;
    this.bc = null;
    this.connected = false;
    this.pingMs = null;
    this._pingInterval = null;

    this.onConnected = null;
    this.onDisconnected = null;
    this.onMessage = null;
    this.onStatus = null;
    this.onPing = null;
  }

  generateCode(len = 5) {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
  }

  cleanup() {
    this.connected = false;
    this.pingMs = null;
    if (this._pingInterval) {
      clearInterval(this._pingInterval);
      this._pingInterval = null;
    }
    if (this.conn) {
      try { this.conn.close(); } catch (_) {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
    if (this.bc) {
      try { this.bc.close(); } catch (_) {}
      this.bc = null;
    }
    this.mode = 'none';
  }

  startLocalDual() {
    this.cleanup();
    this.mode = 'local-dual';
    this.role = 'both';
    this.connected = true;
    if (this.onConnected) this.onConnected();
  }

  _startPingLoop() {
    if (this._pingInterval) clearInterval(this._pingInterval);
    this.pingMs = null;
    const sendProbe = () => {
      if (!this.connected || this.mode === 'local-dual') return;
      this.send({ type: '__net_ping', t: performance.now() });
    };
    setTimeout(sendProbe, 150);
    this._pingInterval = setInterval(sendProbe, 1000);
  }

  _handleInternalPing(msg) {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === '__net_ping') {
      this.send({ type: '__net_pong', t: msg.t });
      return true;
    }
    if (msg.type === '__net_pong' && typeof msg.t === 'number') {
      const rtt = Math.max(1, Math.round(performance.now() - msg.t));
      this.pingMs = this.pingMs === null ? rtt : Math.round(this.pingMs * 0.55 + rtt * 0.45);
      if (this.onPing) this.onPing(this.pingMs);
      return true;
    }
    return false;
  }

  // Fast offline-capable Dual-Tab P2P via BroadcastChannel
  startTabRoom(existingCode = null) {
    this.cleanup();
    const isJoiner = Boolean(existingCode);
    this.roomCode = (existingCode || this.generateCode()).toUpperCase();
    this.mode = isJoiner ? 'tab-client' : 'tab-host';
    this.role = isJoiner ? 'p2' : 'p1';

    this.bc = new BroadcastChannel(`ikilimuhur-bc-${this.roomCode}`);
    this.bc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (this._handleInternalPing(msg)) return;
      if (msg.type === '__tab_hello' && this.role === 'p1') {
        this.bc.postMessage({ type: '__tab_ack' });
        if (!this.connected) {
          this.connected = true;
          this._startPingLoop();
          if (this.onConnected) this.onConnected();
        }
        return;
      }
      if (msg.type === '__tab_ack' && this.role === 'p2') {
        if (!this.connected) {
          this.connected = true;
          this._startPingLoop();
          if (this.onConnected) this.onConnected();
        }
        return;
      }
      if (this.onMessage) this.onMessage(msg);
    };

    if (isJoiner) {
      this.bc.postMessage({ type: '__tab_hello' });
    }
    return this.roomCode;
  }

  // Online WebRTC Host via PeerJS
  hostOnlineRoom() {
    this.cleanup();
    this.mode = 'webrtc-host';
    this.role = 'p1';
    this.roomCode = this.generateCode(5);

    if (typeof window.Peer === 'undefined') {
      if (this.onStatus) {
        this.onStatus('PeerJS yüklenemedi (internet bağlantısını kontrol et veya İki Sekme modunu kullan).');
      }
      return this.roomCode;
    }

    const peerId = PEER_PREFIX + this.roomCode;
    this.peer = new window.Peer(peerId, {
      config: { iceServers: ICE_SERVERS }
    });

    this.peer.on('open', () => {
      if (this.onStatus) {
        this.onStatus('🟢 Oda aktif! Arkadaşının kodu girip bağlanması bekleniyor...');
      }
    });

    this.peer.on('connection', (conn) => {
      if (this.conn && this.connected) {
        // Room already has 2 players
        conn.on('open', () => conn.send({ type: 'full' }));
        return;
      }
      this.conn = conn;
      this._bindPeerConn(conn);
    });

    this.peer.on('error', (err) => {
      if (err && err.type === 'unavailable-id') {
        // Regenerate code if collision
        this.hostOnlineRoom();
        return;
      }
      if (this.onStatus) {
        this.onStatus(`Ağ uyarısı: ${err.type || err.message}`);
      }
    });

    return this.roomCode;
  }

  // Online WebRTC Joiner via PeerJS
  joinOnlineRoom(codeInput) {
    const clean = (codeInput || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      if (this.onStatus) this.onStatus('Lütfen geçerli 5 haneli oda kodunu gir.');
      return;
    }

    this.cleanup();
    this.mode = 'webrtc-client';
    this.role = 'p2';
    this.roomCode = clean;

    if (typeof window.Peer === 'undefined') {
      if (this.onStatus) this.onStatus('PeerJS yüklenemedi. İnternet bağlantını kontrol et.');
      return;
    }

    if (this.onStatus) this.onStatus(`"${clean}" odasına P2P bağlantı kuruluyor...`);

    this.peer = new window.Peer({
      config: { iceServers: ICE_SERVERS }
    });

    this.peer.on('open', () => {
      const hostId = PEER_PREFIX + clean;
      const conn = this.peer.connect(hostId, { reliable: true });
      this.conn = conn;
      this._bindPeerConn(conn);
    });

    this.peer.on('error', (err) => {
      if (err && err.type === 'peer-unavailable') {
        if (this.onStatus) this.onStatus('❌ Bu kodla açık bir oda bulunamadı. Kodu kontrol et!');
      } else if (this.onStatus) {
        this.onStatus(`Bağlantı hatası: ${err.type || err.message}`);
      }
    });
  }

  _bindPeerConn(conn) {
    conn.on('open', () => {
      this.connected = true;
      this._startPingLoop();
      if (this.onStatus) this.onStatus('🟢 Bağlantı kuruldu! Oyun başlıyor...');
      if (this.onConnected) this.onConnected();
    });

    conn.on('data', (data) => {
      if (this._handleInternalPing(data)) return;
      if (data && data.type === 'full') {
        if (this.onStatus) this.onStatus('Bu oda zaten 2 kişiyle dolu!');
        conn.close();
        return;
      }
      if (this.onMessage) this.onMessage(data);
    });

    conn.on('close', () => {
      const wasConnected = this.connected;
      this.connected = false;
      if (wasConnected && this.onDisconnected) this.onDisconnected();
    });

    conn.on('error', () => {
      if (this.onStatus) this.onStatus('P2P veri kanalı kesildi.');
    });
  }

  send(payload) {
    if (!this.connected) return;
    if (this.conn && this.conn.open) {
      this.conn.send(payload);
    } else if (this.bc) {
      this.bc.postMessage(payload);
    }
  }

  isAuthoritative() {
    return this.role === 'p1' || this.role === 'both';
  }
}
