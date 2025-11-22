import { Emitter } from "../lib/emitter";
import type { SignalData } from "../shared/protocol";

export type PeerLinkState = "connecting" | "connected" | "failed" | "closed";

export interface PeerEvents {
  link: [state: PeerLinkState];
  pose: [data: ArrayBuffer];
  reliable: [data: string];
  bulk: [data: string | ArrayBuffer];
}

const CONNECT_TIMEOUT_MS = 20_000;
const DISCONNECT_GRACE_MS = 6_000;
const MAX_ICE_RESTARTS = 2;
const BULK_HIGH_WATER = 1024 * 1024;
const BULK_LOW_WATER = 256 * 1024;

export class Peer {
  readonly id: string;
  readonly events = new Emitter<PeerEvents>();
  link: PeerLinkState = "connecting";

  readonly #initiator: boolean;
  readonly #pc: RTCPeerConnection;
  readonly #pose: RTCDataChannel;
  readonly #reliable: RTCDataChannel;
  readonly #bulk: RTCDataChannel;
  readonly #sendSignal: (data: SignalData) => void;
  #pendingCandidates: RTCIceCandidateInit[] = [];
  #disconnectTimer: ReturnType<typeof setTimeout> | null = null;
  #connectTimer: ReturnType<typeof setTimeout> | null = null;
  #restarts = 0;
  #closed = false;

  constructor(id: string, initiator: boolean, iceServers: RTCIceServer[], sendSignal: (data: SignalData) => void) {
    this.id = id;
    this.#initiator = initiator;
    this.#sendSignal = sendSignal;

    const pc = (this.#pc = new RTCPeerConnection({ iceServers }));
    this.#pose = pc.createDataChannel("pose", { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    this.#reliable = pc.createDataChannel("reliable", { negotiated: true, id: 1 });
    this.#bulk = pc.createDataChannel("bulk", { negotiated: true, id: 2 });
    for (const channel of [this.#pose, this.#reliable, this.#bulk]) {
      channel.binaryType = "arraybuffer";
      channel.onopen = () => this.#checkOpen();
      channel.onclose = () => this.#channelClosed();
    }
    this.#pose.onmessage = (e) => {
      if (e.data instanceof ArrayBuffer) this.events.emit("pose", e.data);
    };
    this.#reliable.onmessage = (e) => {
      if (typeof e.data === "string") this.events.emit("reliable", e.data);
    };
    this.#bulk.onmessage = (e) => this.events.emit("bulk", e.data as string | ArrayBuffer);

    pc.onicecandidate = (e) => {
      const c = e.candidate;
      if (c) {
        this.#sendSignal({
          kind: "candidate",
          candidate: { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex, usernameFragment: c.usernameFragment },
        });
      }
    };
    pc.onconnectionstatechange = () => this.#connectionStateChanged();

    this.#connectTimer = setTimeout(() => {
      this.#connectTimer = null;
      if (this.link === "connecting") this.#setLink("failed");
    }, CONNECT_TIMEOUT_MS);
  }

  async start(): Promise<void> {
    if (!this.#initiator) return;
    try {
      await this.#offer(false);
    } catch (err) {
      console.warn(`[peer ${this.id}] could not create offer`, err);
      this.#setLink("failed");
    }
  }

  async handleSignal(data: SignalData): Promise<void> {
    if (this.#closed) return;
    const pc = this.#pc;
    try {
      if (data.kind === "offer") {
        if (this.#initiator) return;
        await pc.setRemoteDescription({ type: "offer", sdp: data.sdp });
        await this.#flushCandidates();
        await pc.setLocalDescription();
        this.#sendSignal({ kind: "answer", sdp: pc.localDescription!.sdp });
      } else if (data.kind === "answer") {
        if (!this.#initiator || pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription({ type: "answer", sdp: data.sdp });
        await this.#flushCandidates();
      } else if (data.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
        else this.#pendingCandidates.push(data.candidate);
      }
    } catch (err) {
      console.warn(`[peer ${this.id}] signaling error`, err);
      if (data.kind !== "candidate") this.#setLink("failed");
    }
  }

  sendPose(data: ArrayBuffer): void {
    if (this.#pose.readyState === "open" && this.#pose.bufferedAmount < 64 * 1024) this.#pose.send(data);
  }

  sendReliable(data: string): boolean {
    if (this.#reliable.readyState !== "open") return false;
    this.#reliable.send(data);
    return true;
  }

  sendBulk(data: string | ArrayBuffer): boolean {
    if (this.#bulk.readyState !== "open") return false;
    this.#bulk.send(data as string);
    return true;
  }

  async bulkWritable(): Promise<void> {
    const channel = this.#bulk;
    if (channel.bufferedAmount <= BULK_HIGH_WATER || channel.readyState !== "open") return;
    channel.bufferedAmountLowThreshold = BULK_LOW_WATER;
    await new Promise<void>((resolve) => {
      const done = () => {
        channel.removeEventListener("bufferedamountlow", done);
        channel.removeEventListener("close", done);
        resolve();
      };
      channel.addEventListener("bufferedamountlow", done);
      channel.addEventListener("close", done);
    });
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    if (this.#disconnectTimer) clearTimeout(this.#disconnectTimer);
    if (this.#connectTimer) clearTimeout(this.#connectTimer);
    this.#pc.onconnectionstatechange = null;
    this.#pc.onicecandidate = null;
    for (const channel of [this.#pose, this.#reliable, this.#bulk]) {
      channel.onopen = channel.onclose = channel.onmessage = null;
    }
    this.#pc.close();
    this.#setLink("closed");
    this.events.clear();
  }

  async #offer(iceRestart: boolean): Promise<void> {
    const pc = this.#pc;
    await pc.setLocalDescription(await pc.createOffer({ iceRestart }));
    this.#sendSignal({ kind: "offer", sdp: pc.localDescription!.sdp });
  }

  async #flushCandidates(): Promise<void> {
    const pending = this.#pendingCandidates;
    this.#pendingCandidates = [];
    for (const candidate of pending) {
      await this.#pc.addIceCandidate(candidate).catch(() => {});
    }
  }

  #checkOpen(): void {
    const all = [this.#pose, this.#reliable, this.#bulk].every((c) => c.readyState === "open");
    if (all) {
      if (this.#connectTimer) clearTimeout(this.#connectTimer);
      this.#connectTimer = null;
      this.#setLink("connected");
    }
  }

  #channelClosed(): void {
    if (!this.#closed && this.link === "connected") this.#setLink("failed");
  }

  #connectionStateChanged(): void {
    if (this.#closed) return;
    const state = this.#pc.connectionState;
    if (state === "connected") {
      if (this.#disconnectTimer) clearTimeout(this.#disconnectTimer);
      this.#disconnectTimer = null;
    } else if (state === "disconnected") {
      this.#disconnectTimer ??= setTimeout(() => {
        this.#disconnectTimer = null;
        if (this.#pc.connectionState === "disconnected") this.#recover();
      }, DISCONNECT_GRACE_MS);
    } else if (state === "failed") {
      this.#recover();
    }
  }

  #recover(): void {
    if (this.#initiator && this.#restarts < MAX_ICE_RESTARTS) {
      this.#restarts++;
      void this.#offer(true).catch(() => this.#setLink("failed"));
    } else if (!this.#initiator && this.#restarts < MAX_ICE_RESTARTS) {
      this.#restarts++;
      this.#disconnectTimer ??= setTimeout(() => {
        this.#disconnectTimer = null;
        if (this.#pc.connectionState !== "connected") this.#setLink("failed");
      }, DISCONNECT_GRACE_MS * 2);
    } else {
      this.#setLink("failed");
    }
  }

  #setLink(state: PeerLinkState): void {
    if (this.link === state || (this.link === "closed" && state !== "closed")) return;
    this.link = state;
    this.events.emit("link", state);
  }
}
