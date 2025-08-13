import Peer, { DataConnection } from 'peerjs';
import type { PeerJSOption } from 'peerjs';
import { MultiplayerMessage } from '../types';

class RobustMultiplayerService {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  
  private onDataCallbacks: ((data: MultiplayerMessage) => void)[] = [];
  private onConnectCallbacks: (() => void)[] = [];
  private onDisconnectCallbacks: (() => void)[] = [];
  private onPeerErrorCallbacks: ((error: Error) => void)[] = [];
  private onServerDisconnectCallbacks: (() => void)[] = [];
  private onReconnectingCallbacks: (() => void)[] = [];
  private onSyncRequestCallbacks: (() => void)[] = [];
  
  private isReconnecting = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectTimer: any = null;

  private heartbeatInterval: any = null;
  private lastReceivedPong = 0;
  private lastSentPing = 0;
  
  private peerId: string | null = null;
  private hostIdForGuest: string | null = null;

  private initializePeer(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (this.peer && !this.peer.destroyed) {
        // If we have a peer and it's not destroyed, we can reuse it.
        // This is important for when the signaling server connection drops and reconnects.
        if (this.peer.id) {
          return resolve(this.peer.id);
        }
      } else if (this.peer) {
        this.peer.destroy();
      }

      const peerOptions = {
        host: '0.peerjs.com',
        port: 443,
        path: '/',
        secure: true,
        debug: 2,
      };

      // We explicitly pass `undefined` for the ID to get a server-assigned one.
      const newPeer = new Peer(undefined, peerOptions);
      this.peer = newPeer;
      
      const onOpen = (id: string) => {
        this.peerId = id;
        (newPeer as any).removeListener('error', onError); // Clean up error listener

        if (this.hostIdForGuest && this.isReconnecting) {
          console.log("Reconnected to PeerJS server, now attempting to reconnect to host peer...");
          const connection = this.peer!.connect(this.hostIdForGuest, { reliable: true });
          this.setupConnection(connection);
        }
        
        newPeer.on('error', (err: any) => {
            console.error('PeerJS runtime error:', err);
            this.onPeerErrorCallbacks.forEach(cb => cb(err));
            this.startReconnecting();
        });
        
        newPeer.on('disconnected', () => {
          this.onServerDisconnectCallbacks.forEach(cb => cb());
          this.startReconnecting();
        });

        resolve(id);
      };
      
      const onError = (err: Error) => {
        console.error('PeerJS initialization error:', err);
        (newPeer as any).removeListener('open', onOpen);
        reject(err);
      };

      newPeer.once('open', onOpen);
      newPeer.once('error', onError);
    });
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
        if (!this.conn || !this.conn.open) {
            this.startReconnecting();
            return;
        }
        if (this.lastSentPing > 0 && Date.now() - this.lastReceivedPong > 15000) {
             console.warn("Heartbeat timeout. Connection might be stale. Starting reconnect.");
             this.startReconnecting();
             return;
        }
        this.send({ type: 'PING' });
        this.lastSentPing = Date.now();
    }, 5000);
  }

  private stopHeartbeat() {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
      this.lastSentPing = 0;
  }

  private startReconnecting() {
    if (this.isReconnecting) return;

    console.log("Starting reconnection process...");
    this.isReconnecting = true;
    this.stopHeartbeat();
    this.onReconnectingCallbacks.forEach(cb => cb());
    
    // Disconnect the current peer object fully to ensure a clean state for the new one.
    if(this.peer) this.peer.destroy();
    this.peer = null;
    this.conn = null;
    
    this.attemptReconnect();
  }

  private attemptReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        console.error("Max reconnection attempts reached. Connection failed.");
        this.onPeerErrorCallbacks.forEach(cb => cb(new Error('connection-failed')));
        this.disconnect();
        return;
    }

    this.reconnectAttempts++;
    const delay = Math.pow(2, this.reconnectAttempts) * 1000;
    console.log(`Attempting to reconnect in ${delay / 1000}s (attempt ${this.reconnectAttempts})`);

    this.reconnectTimer = setTimeout(() => {
        if (this.hostIdForGuest) { // Guest
            this.join(this.hostIdForGuest).catch(() => this.attemptReconnect());
        } else { // Host
            this.host().catch(() => this.attemptReconnect());
        }
    }, delay);
  }

  private onSuccessfulReconnect() {
      console.log("Reconnection successful.");
      this.isReconnecting = false;
      this.reconnectAttempts = 0;
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
  }

  private setupConnection(connection: DataConnection) {
    this.conn = connection;

    connection.on('open', () => {
      this.onSuccessfulReconnect();
      this.onConnectCallbacks.forEach(cb => cb());
      
      if (this.hostIdForGuest) { // I am a guest
        this.send({ type: 'REQUEST_SYNC' });
      } else { // I am a host
        this.lastReceivedPong = Date.now();
        this.startHeartbeat();
      }
    });

    connection.on('data', (data: any) => {
      const message = data as MultiplayerMessage;

      if (this.hostIdForGuest) { // Guest logic
        if (message.type === 'PING') {
          this.send({ type: 'PONG' });
          return;
        }
      } else { // Host logic
        if (message.type === 'PONG') {
          this.lastReceivedPong = Date.now();
          return;
        }
        if (message.type === 'REQUEST_SYNC') {
          this.onSyncRequestCallbacks.forEach(cb => cb());
          return;
        }
      }
      this.onDataCallbacks.forEach(cb => cb(message));
    });

    connection.on('close', () => {
      this.onDisconnectCallbacks.forEach(cb => cb());
      this.startReconnecting();
    });

    connection.on('error', (err: any) => {
      this.onPeerErrorCallbacks.forEach(cb => cb(err));
      this.startReconnecting();
    });
  }

  public async host(): Promise<string> {
    const peerId = await this.initializePeer();
    this.peer!.on('connection', (connection: DataConnection) => {
      if (this.conn && this.conn.open) {
        connection.close();
        return;
      }
      this.setupConnection(connection);
    });
    return peerId;
  }

  public async join(hostId: string): Promise<void> {
    this.hostIdForGuest = hostId;
    await this.initializePeer();
    const connection = this.peer!.connect(hostId, { reliable: true });
    this.setupConnection(connection);
  }

  public send(data: MultiplayerMessage) {
    if (this.conn && this.conn.open) {
      this.conn.send(data);
    } else {
      console.warn('Cannot send data, no active connection.');
    }
  }
  
  public onData(callback: (data: MultiplayerMessage) => void): () => void { this.onDataCallbacks.push(callback); return () => { this.onDataCallbacks = this.onDataCallbacks.filter(cb => cb !== callback); }; }
  public onConnect(callback: () => void): () => void { this.onConnectCallbacks.push(callback); return () => { this.onConnectCallbacks = this.onConnectCallbacks.filter(cb => cb !== callback); }; }
  public onDisconnect(callback: () => void): () => void { this.onDisconnectCallbacks.push(callback); return () => { this.onDisconnectCallbacks = this.onDisconnectCallbacks.filter(cb => cb !== callback); }; }
  public onPeerError(callback: (error: Error) => void): () => void { this.onPeerErrorCallbacks.push(callback); return () => { this.onPeerErrorCallbacks = this.onPeerErrorCallbacks.filter(cb => cb !== callback); }; }
  public onServerDisconnect(callback: () => void): () => void { this.onServerDisconnectCallbacks.push(callback); return () => { this.onServerDisconnectCallbacks = this.onServerDisconnectCallbacks.filter(cb => cb !== callback); }; }
  public onReconnecting(callback: () => void): () => void { this.onReconnectingCallbacks.push(callback); return () => { this.onReconnectingCallbacks = this.onReconnectingCallbacks.filter(cb => cb !== callback); }; }
  public onSyncRequest(callback: () => void): () => void { this.onSyncRequestCallbacks.push(callback); return () => { this.onSyncRequestCallbacks = this.onSyncRequestCallbacks.filter(cb => cb !== callback); }; }
  
  public disconnect() {
    this.stopHeartbeat();
    clearTimeout(this.reconnectTimer);
    this.conn?.close();
    this.peer?.destroy();
    this.peer = null;
    this.conn = null;
    this.onDataCallbacks = [];
    this.onConnectCallbacks = [];
    this.onDisconnectCallbacks = [];
    this.onPeerErrorCallbacks = [];
    this.onServerDisconnectCallbacks = [];
    this.onReconnectingCallbacks = [];
    this.onSyncRequestCallbacks = [];
    this.isReconnecting = false;
    this.reconnectAttempts = 0;
  }
}

export const multiplayerService = new RobustMultiplayerService();