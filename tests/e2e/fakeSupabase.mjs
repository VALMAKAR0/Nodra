// Kleine Nachbildung der Supabase-Schnittstellen (Anmeldung, Tabellen, Speicher) für die Sync-Tests.
// Zwei Browser-Kontexte teilen sich denselben Zustand, so entstehen zwei „Geräte“.
const HOST = "https://tqiymwcjchizslknctmi.supabase.co";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };

export function newFake() {
  return { users: new Map(), profiles: new Map(), items: new Map(), blobs: new Map(), rev: 0, log: [] };
}

const uidOf = (email) => "u-" + Buffer.from(email).toString("hex").slice(0, 12).padEnd(12, "0");
const val = (p) => (p ?? "").replace(/^(eq|gt)\./, "");

export async function install(ctx, f) {
  await ctx.route(HOST + "/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const send = (status, body, extra = {}) =>
      route.fulfill({ status, headers: { ...cors, "content-type": typeof body === "string" || body instanceof Buffer ? "application/octet-stream" : "application/json", ...extra }, body: body === undefined ? "" : typeof body === "string" || body instanceof Buffer ? body : JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = () => {
      try {
        return JSON.parse(req.postData() ?? "{}");
      } catch {
        return {};
      }
    };
    // Anmeldung
    if (path === "/auth/v1/otp") return send(200, {});
    if (path === "/auth/v1/verify") {
      const b = json();
      if (b.token !== "123456") return send(403, { msg: "Token has expired or is invalid" });
      const id = uidOf(b.email);
      f.users.set(id, b.email);
      return send(200, { access_token: "at:" + id, refresh_token: "rt:" + id, expires_in: 3600, user: { id, email: b.email } });
    }
    if (path === "/auth/v1/token") {
      const id = json().refresh_token.slice(3);
      return send(200, { access_token: "at:" + id, refresh_token: "rt:" + id, expires_in: 3600, user: { id, email: f.users.get(id) } });
    }
    if (path === "/auth/v1/logout") return send(204);
    const auth = (req.headers()["authorization"] ?? "").replace("Bearer ", "");
    const uid = auth.startsWith("at:") ? auth.slice(3) : null;
    if (!uid) return send(401, { message: "JWT expired" });
    const q = url.searchParams;

    if (path === "/rest/v1/sync_profile") {
      if (req.method() === "GET") return send(200, f.profiles.has(uid) ? [f.profiles.get(uid)] : []);
      if (req.method() === "POST") {
        const b = json();
        f.profiles.set(uid, { salt_p: b.salt_p, wrapped_p: b.wrapped_p, salt_r: b.salt_r, wrapped_r: b.wrapped_r });
        return send(201, "");
      }
      if (req.method() === "DELETE") {
        f.profiles.delete(uid);
        return send(204);
      }
    }
    if (path === "/rest/v1/sync_items") {
      const key = (k, id) => `${uid}|${k}|${id}`;
      if (req.method() === "GET") {
        const after = Number(val(q.get("rev")));
        const limit = Number(q.get("limit") ?? 100);
        const rows = [...f.items.values()].filter((r) => r.user_id === uid && r.rev > after).sort((a, b) => a.rev - b.rev).slice(0, limit);
        return send(200, rows.map(({ user_id, ...r }) => r));
      }
      if (req.method() === "POST") {
        const b = json();
        const k = key(b.kind, b.id);
        if (f.items.has(k)) return send(409, { message: "duplicate key" });
        const row = { user_id: uid, kind: b.kind, id: b.id, payload: b.payload, deleted: !!b.deleted, stamp: b.stamp, rev: ++f.rev };
        f.items.set(k, row);
        return send(201, [{ rev: row.rev }]);
      }
      if (req.method() === "PATCH") {
        const k = key(val(q.get("kind")), decodeURIComponent(val(q.get("id"))));
        const row = f.items.get(k);
        if (!row || row.rev !== Number(val(q.get("rev")))) return send(200, []);
        const b = json();
        Object.assign(row, { payload: b.payload, deleted: !!b.deleted, stamp: b.stamp, rev: ++f.rev });
        return send(200, [{ rev: row.rev }]);
      }
      if (req.method() === "DELETE") {
        for (const [k, r] of [...f.items]) if (r.user_id === uid) f.items.delete(k);
        return send(204);
      }
    }
    // Speicher
    if (path.startsWith("/storage/v1/object/list/")) return send(200, [...f.blobs.keys()].filter((n) => n.startsWith(uid + "/")).map((n) => ({ name: n.slice(uid.length + 1) })));
    if (path.startsWith("/storage/v1/object/authenticated/sync-blobs/")) {
      const b = f.blobs.get(decodeURIComponent(path.replace("/storage/v1/object/authenticated/sync-blobs/", "")));
      return b ? route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/octet-stream" }, body: b }) : send(404, { message: "not found" });
    }
    if (path.startsWith("/storage/v1/object/sync-blobs/") && req.method() === "POST") {
      f.blobs.set(decodeURIComponent(path.replace("/storage/v1/object/sync-blobs/", "")), req.postDataBuffer());
      return send(200, { Key: "ok" });
    }
    if (path === "/storage/v1/object/sync-blobs" && req.method() === "DELETE") {
      for (const n of json().prefixes ?? []) f.blobs.delete(n);
      return send(200, []);
    }
    return send(404, { message: "unbekannt " + path });
  });
}
