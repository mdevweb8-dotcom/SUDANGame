import { AnimationStateName } from '../../types/character';

export interface NetworkPlayerStatePacket {
  playerId: string;
  displayName: string;
  roomId?: string;
  clothingColor?: string;
  position: { x: number; y: number; z: number };
  yaw: number;
  animation: AnimationStateName;
  timestamp: number;
}

export interface NetworkChatPacket {
  id: string;
  playerId: string;
  displayName: string;
  messageAr: string;
  timestamp: number;
}

export type MultiplayerStatus = 'offline_solo' | 'room_ready' | 'connecting' | 'connected';

export interface MultiplayerCallbacks {
  onRemoteState?: (packet: NetworkPlayerStatePacket) => void;
  onRemoteLeave?: (playerId: string) => void;
  onChatMessage?: (chat: NetworkChatPacket) => void;
  onStatusChange?: (status: MultiplayerStatus, roomId: string | null) => void;
}

/**
 * MultiplayerSystem:
 * Supports both live WebSocket LAN rooms (/ws on the Node host) and local browser
 * BroadcastChannel tab sync, with real remote state tracking and chat relay.
 */
export class MultiplayerSystem {
  private status: MultiplayerStatus = 'offline_solo';
  private channel: BroadcastChannel | null = null;
  private socket: WebSocket | null = null;
  private roomId: string | null = null;
  private localPlayerId: string | null = null;
  private localDisplayName = 'لاعب';
  private callbacks: MultiplayerCallbacks = {};
  private remotePlayers = new Map<string, NetworkPlayerStatePacket>();

  public getStatus(): MultiplayerStatus {
    return this.status;
  }

  public getRoomId(): string | null {
    return this.roomId;
  }

  public getRemotePlayers(): NetworkPlayerStatePacket[] {
    return Array.from(this.remotePlayers.values());
  }

  public setCallbacks(callbacks: MultiplayerCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  public initLocalSession(playerId: string, callbacks?: MultiplayerCallbacks): void {
    this.localPlayerId = playerId;
    if (callbacks) {
      this.callbacks = { ...this.callbacks, ...callbacks };
    }
    if (typeof BroadcastChannel !== 'undefined' && !this.channel) {
      this.channel = new BroadcastChannel('sudan_life_rp_sync_v1');
      this.channel.onmessage = (event) => {
        const msg = event.data as { kind?: string; packet?: NetworkPlayerStatePacket; chat?: NetworkChatPacket };
        if (msg?.kind === 'state' && msg.packet && msg.packet.playerId !== this.localPlayerId) {
          this.remotePlayers.set(msg.packet.playerId, msg.packet);
          this.callbacks.onRemoteState?.(msg.packet);
        } else if (msg?.kind === 'chat' && msg.chat) {
          this.callbacks.onChatMessage?.(msg.chat);
        }
      };
      if (this.status === 'offline_solo') {
        this.status = 'room_ready';
        this.callbacks.onStatusChange?.(this.status, this.roomId);
      }
    }
  }

  public connectToLanServer(
    serverWsUrl: string,
    roomId: string,
    playerId: string,
    displayName: string
  ): void {
    this.disconnectLan();
    this.localPlayerId = playerId;
    this.localDisplayName = displayName;
    this.roomId = roomId.trim() || 'khartoum_main';
    this.status = 'connecting';
    this.callbacks.onStatusChange?.(this.status, this.roomId);

    try {
      const ws = new WebSocket(serverWsUrl);
      this.socket = ws;

      ws.onopen = () => {
        this.status = 'connected';
        this.callbacks.onStatusChange?.('connected', this.roomId);
        ws.send(
          JSON.stringify({
            type: 'join',
            roomId: this.roomId,
            playerId: this.localPlayerId,
            displayName: this.localDisplayName,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data));
          if (data.type === 'state' && data.packet && data.packet.playerId !== this.localPlayerId) {
            this.remotePlayers.set(data.packet.playerId, data.packet);
            this.callbacks.onRemoteState?.(data.packet);
          } else if (data.type === 'leave' && data.playerId) {
            this.remotePlayers.delete(data.playerId);
            this.callbacks.onRemoteLeave?.(data.playerId);
          } else if (data.type === 'chat' && data.chat) {
            this.callbacks.onChatMessage?.(data.chat);
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        this.socket = null;
        this.status = this.channel ? 'room_ready' : 'offline_solo';
        this.remotePlayers.clear();
        this.callbacks.onStatusChange?.(this.status, null);
      };

      ws.onerror = () => {
        this.status = this.channel ? 'room_ready' : 'offline_solo';
        this.callbacks.onStatusChange?.(this.status, null);
      };
    } catch {
      this.status = this.channel ? 'room_ready' : 'offline_solo';
      this.callbacks.onStatusChange?.(this.status, null);
    }
  }

  public disconnectLan(): void {
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // ignore
      }
      this.socket = null;
    }
    this.remotePlayers.clear();
    this.roomId = null;
    this.status = this.channel ? 'room_ready' : 'offline_solo';
    this.callbacks.onStatusChange?.(this.status, null);
  }

  public broadcastState(packet: NetworkPlayerStatePacket): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN && this.roomId) {
      this.socket.send(
        JSON.stringify({
          type: 'state',
          roomId: this.roomId,
          packet: { ...packet, roomId: this.roomId },
        })
      );
    }
    if (this.channel && (this.status === 'room_ready' || this.status === 'connected')) {
      this.channel.postMessage({ kind: 'state', packet });
    }
  }

  public sendChat(messageAr: string): NetworkChatPacket | null {
    const clean = messageAr.trim();
    if (!clean || !this.localPlayerId) return null;
    const chat: NetworkChatPacket = {
      id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      playerId: this.localPlayerId,
      displayName: this.localDisplayName,
      messageAr: clean,
      timestamp: Date.now(),
    };
    if (this.socket && this.socket.readyState === WebSocket.OPEN && this.roomId) {
      this.socket.send(JSON.stringify({ type: 'chat', roomId: this.roomId, chat }));
    }
    if (this.channel) {
      this.channel.postMessage({ kind: 'chat', chat });
    }
    this.callbacks.onChatMessage?.(chat);
    return chat;
  }

  public dispose(): void {
    this.disconnectLan();
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    this.status = 'offline_solo';
  }
}
