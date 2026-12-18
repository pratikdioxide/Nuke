import { q, sha256 } from "./db";
import { RequestBodyError, readBytesLimited } from "./request-body";
import { contentTypeFor } from "./shared";

/** A project's live data: one JSON document that its pages read and save through window.NukeData. */
export const MAX_DATA_BYTES = 1024 * 1024;
const KEEP_MIRRORED = 20;

export type LiveProject = {
  id: number;
  /** the live deployment */
  did: number;
  /** the project has a site password (visitors reaching this code have already unlocked it) */
  hasPassword: boolean;
  /** the owner switched on "anyone with the link" in Settings */
  dataPublic: boolean;
  /** the signed-in dashboard owner is making this request */
  owner: boolean;
  /** the live deployment is the newest successful one and was made by the file editor */
  editedLatest: boolean;
};

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

/** Writes the data into the project's own data.json (in place on the live deployment: no new deployment is created). */
async function mirrorDataFile(deploymentId: number, projectId: number, value: unknown): Promise<string> {
  const bytes = Buffer.from(JSON.stringify(value, null, 2) + "\n", "utf8");
  const hash = sha256(bytes);
  const old = (await q<{ hash: string }>(`SELECT hash FROM nuke_files WHERE deployment_id=$1 AND path='data.json'`, [deploymentId]))[0]?.hash;
  if (old !== hash) {
    await q("INSERT INTO nuke_blobs (hash,size,data) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [hash, bytes.length, bytes]);
    await q(
      `INSERT INTO nuke_files (deployment_id, path, hash, size, content_type) VALUES ($1,'data.json',$2,$3,$4)
       ON CONFLICT (deployment_id, path) DO UPDATE SET hash=EXCLUDED.hash, size=EXCLUDED.size, content_type=EXCLUDED.content_type`,
      [deploymentId, hash, bytes.length, contentTypeFor("data.json")],
    );
    await q(
      `UPDATE nuke_deployments SET file_count=(SELECT COUNT(*) FROM nuke_files WHERE deployment_id=$1),
              total_bytes=(SELECT COALESCE(SUM(size),0) FROM nuke_files WHERE deployment_id=$1) WHERE id=$1`,
      [deploymentId],
    );
    if (old) await q("DELETE FROM nuke_blobs WHERE hash=$1 AND NOT EXISTS (SELECT 1 FROM nuke_files WHERE hash=$1)", [old]);
  }
  await q(
    `UPDATE nuke_site_data SET file_hash=$2, mirrored=(ARRAY[$2::text] || array_remove(mirrored, $2::text))[1:${KEEP_MIRRORED}] WHERE project_id=$1`,
    [projectId, hash],
  );
  return hash;
}

type Row = { data: unknown; rev: number; updated_at: string; file_hash: string | null; mirrored: string[] | null };

async function read(p: LiveProject) {
  const row = (await q<Row>("SELECT data, rev, updated_at, file_hash, mirrored FROM nuke_site_data WHERE project_id=$1", [p.id]))[0];
  let out: { data: unknown; rev: number; updated_at: string | null } = { data: row?.data ?? {}, rev: row?.rev ?? 0, updated_at: row?.updated_at ?? null };
  if (!row?.file_hash) return out; // nothing saved yet (or saved before this feature): the first save writes the file

  try {
    const f = (await q<{ hash: string }>(`SELECT hash FROM nuke_files WHERE deployment_id=$1 AND path='data.json'`, [p.did]))[0];
    if (!f || f.hash === row.file_hash) return out;
    const staleCopy = (row.mirrored ?? []).includes(f.hash); // an older copy that we wrote ourselves, not a hand edit
    if (p.editedLatest && !staleCopy) {
      // data.json was changed by hand in the file editor -> take it, if it is valid JSON
      const blob = (await q<{ data: Buffer }>("SELECT data FROM nuke_blobs WHERE hash=$1", [f.hash]))[0];
      const parsed = blob ? JSON.parse(blob.data.toString("utf8")) : null;
      if (parsed && typeof parsed === "object") {
        const r = (await q<{ data: unknown; rev: number; updated_at: string }>(
          `UPDATE nuke_site_data SET data=$2::jsonb, rev=rev+1, file_hash=$3,
                  mirrored=(ARRAY[$3::text] || array_remove(mirrored, $3::text))[1:${KEEP_MIRRORED}], updated_at=NOW()
           WHERE project_id=$1 RETURNING data, rev, updated_at`,
          [p.id, JSON.stringify(parsed), f.hash],
        ))[0];
        return { data: r.data, rev: r.rev, updated_at: r.updated_at };
      }
    } else {
      // a fresh upload, a rollback or a stale editor copy brought another data.json: the live data wins, so repair the file
      await mirrorDataFile(p.did, p.id, row.data);
    }
  } catch (e) { console.error("live data sync:", (e as Error).message); }
  return out;
}

/** GET / HEAD / POST / PUT on /<slug>/api/__data */
export async function handleLiveData(req: Request, p: LiveProject, head: boolean): Promise<Response> {
  // Sites are public by default, so reading or changing the data needs one of: the owner is signed in,
  // the site has a password (already entered), or the owner opted in with "anyone with the link".
  if (!(p.owner || p.hasPassword || p.dataPublic)) {
    return reply(403, { error: "Live data is locked. Sign in to Nuke in this browser, turn on \"Anyone with the link\" in the project's Settings, or protect the site with a password." });
  }

  if (req.method === "GET" || req.method === "HEAD") {
    const out = await read(p);
    return head ? new Response(null, { headers: JSON_HEADERS }) : reply(200, out);
  }

  if (req.method === "POST" || req.method === "PUT") {
    let body: Buffer;
    try { body = await readBytesLimited(req, MAX_DATA_BYTES); }
    catch (e) { return reply(e instanceof RequestBodyError ? e.status : 400, { error: e instanceof RequestBodyError ? e.message : "Bad request." }); }
    let parsed: unknown;
    try { parsed = JSON.parse(body.toString("utf8") || "null"); } catch { return reply(400, { error: "Body must be valid JSON." }); }
    // accept either the data itself or { data: ... }
    const value = parsed && typeof parsed === "object" && !Array.isArray(parsed) && "data" in (parsed as object) && Object.keys(parsed as object).length === 1
      ? (parsed as { data: unknown }).data : parsed;
    if (value === null || value === undefined) return reply(400, { error: "Nothing to save." });

    const row = (await q<{ rev: number; updated_at: string }>(
      `INSERT INTO nuke_site_data (project_id, data, rev, updated_at) VALUES ($1, $2::jsonb, 1, NOW())
       ON CONFLICT (project_id) DO UPDATE SET data=EXCLUDED.data, rev=nuke_site_data.rev+1, updated_at=NOW()
       RETURNING rev, updated_at`,
      [p.id, JSON.stringify(value)],
    ))[0];
    let file = false;
    try { await mirrorDataFile(p.did, p.id, value); file = true; }
    catch (e) { console.error("live data file write:", (e as Error).message); }
    return reply(200, { ok: true, rev: row.rev, updated_at: row.updated_at, file });
  }

  return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, POST, PUT" } });
}

/**
 * window.NukeData (also available as window.LabData, so pages written for Lab keep working here).
 * - Tries /<slug>/api/__data first and falls back to /api/__data (a site opened on <slug>.<root> is mapped by the Worker).
 * - Failures are no longer silent: they are logged to the console and set()/get() reject with the server's message.
 */
export function dataHelperScript(slug: string): string {
  return `(function(){var B=[${JSON.stringify(`/${slug}/api/__data`)},"/api/__data"],U=B[0],ok=false,rev=-1,timer=null,pending=null,subs=[],poll=null;` +
    `function go(u,o){return fetch(u,o).then(function(r){return r.json().catch(function(){return null}).then(function(j){return{r:r,j:j}})})}` +
    `function call(o){return go(U,o).then(function(x){if(x.r.status===404&&!ok&&U===B[0]){U=B[1];return go(U,o)}return x}).then(function(x){` +
    `if(!x.r.ok){var m=(x.j&&x.j.error)||("HTTP "+x.r.status);console.error("NukeData: "+m);throw new Error(m)}ok=true;return x.j})}` +
    `function get(){return call({cache:"no-store"}).then(function(j){rev=j.rev;return j.data})}` +
    `function flush(){var d=pending;pending=null;timer=null;return call({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}).then(function(j){if(j&&j.rev!=null)rev=j.rev;return j})}` +
    `function set(d,wait){pending=d;clearTimeout(timer);if(wait===0)return flush();timer=setTimeout(function(){flush().catch(function(){})},wait==null?400:wait);return Promise.resolve()}` +
    `function watch(cb,ms){subs.push(cb);if(poll)return;poll=setInterval(function(){if(pending)return;call({cache:"no-store"}).then(function(j){if(j.rev!==rev){rev=j.rev;subs.forEach(function(f){f(j.data)})}}).catch(function(){})},ms||3000)}` +
    `addEventListener("pagehide",function(){if(pending)flush().catch(function(){})});` +
    `window.NukeData=window.LabData={get:get,set:set,watch:watch}})();`;
}
