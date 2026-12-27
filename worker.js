import { DurableObject } from "cloudflare:workers";
export default {
  fetch(req, env) {
    const m = new URL(req.url).pathname.match(/^\/ws\/(lobby-[1-8])$/);
    if (!m || req.headers.get("Upgrade") !== "websocket") return new Response("Not found", { status: 404 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  }
};
export class Room extends DurableObject {
  players = new Map();
  fetch() {
    if (this.players.size >= 16) return new Response("Full", { status: 503 });
    const [client, ws] = Object.values(new WebSocketPair());
    const id = crypto.randomUUID().slice(0, 8);
    ws.accept();
    this.players.set(ws, id);
    ws.addEventListener("message", e => {
      if (typeof e.data !== "string" || e.data.length > 200) return;
      let d; try { d = JSON.parse(e.data); } catch { return; }
      this.send({ id, n: String(d?.n || "Rider").slice(0, 12), s: Number(d?.s) || 0, best: Number(d?.best) || 0 }, ws);
    });
    const leave = () => { if (this.players.delete(ws)) this.send({ id, gone: true }); };
    ws.addEventListener("close", leave);
    ws.addEventListener("error", leave);
    return new Response(null, { status: 101, webSocket: client });
  }
  send(msg, from) {
    for (const ws of this.players.keys()) if (ws !== from) try { ws.send(JSON.stringify(msg)); } catch {}
  }
}
