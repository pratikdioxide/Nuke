import CopyButton from "@/components/CopyButton";
import { SUPPORTED_PACKAGES } from "@/lib/shared";

export type DocId = "start" | "prompts" | "env" | "data" | "functions" | "example" | "git" | "manage" | "limits" | "fix";

export const DOC_SECTIONS: { id: DocId; label: string; blurb: string }[] = [
  { id: "start", label: "Quick start", blurb: "Create a project and deploy your first site." },
  { id: "prompts", label: "Copy prompts", blurb: "Paste into an AI to build sites that fit Nuke." },
  { id: "env", label: "Environment variables", blurb: "Store secrets and public config safely." },
  { id: "data", label: "Live data (JSON)", blurb: "Pages that save what you type, with no backend code." },
  { id: "functions", label: "Functions (api/)", blurb: "Write server-side endpoints inside an api/ folder." },
  { id: "example", label: "Example: tracker", blurb: "A full project that stores data in a database." },
  { id: "git", label: "GitHub & deploy hooks", blurb: "Deploy from a repo and redeploy on every push." },
  { id: "manage", label: "Editing & rollback", blurb: "Edit files, redeploy and roll back." },
  { id: "limits", label: "Limits", blurb: "File counts, sizes and reserved names." },
  { id: "fix", label: "Troubleshooting", blurb: "Common problems and how to fix them." },
];

const PROMPT_SITE = `You are building a website that will be hosted on "Nuke", a private hosting app. Follow these rules exactly.

OUTPUT
- Give me every file as its own code block with the path as a heading (index.html, style.css, app.js ...).
- The entry file MUST be index.html in the root. Use RELATIVE paths (./style.css, not /style.css).
- No build step, no npm. Plain HTML/CSS/JS only. CDN <script> tags are fine.

SAVING DATA (no backend needed)
- Nuke injects a helper into every HTML page:
    NukeData.get()      -> Promise of the saved object ({} when nothing is saved yet)
    NukeData.set(obj)   -> saves the WHOLE object (debounced, automatic, no Save button)
    NukeData.watch(cb)  -> cb(newData) runs when the data changes in another tab/device
- Keep everything under ONE object, e.g. { todos: [...] }. Save on every change.
- Also give me a starting data.json with the same shape. The page should fall back to fetch('data.json') while NukeData.get() returns {}.
- Do not store secrets in the data. Max 1 MB.
- Public settings are in window.NUKE_ENV. Never put secrets in browser code.

TASK
Build: <DESCRIBE YOUR SITE HERE>`;

const PROMPT_FN = `You are writing a backend function for a project hosted on "Nuke". Follow these rules exactly.

LOCATION
- Put each function in the api/ folder: api/<name>.js (or .ts). The page calls it with fetch('/api/<name>').
- api/users/index.js -> /api/users.

HANDLER SHAPE (use ONE)
  export default async function handler(req, res) { ... }
  -- or --
  export async function GET(request) { return Response.json({ ok: true }); }   // also POST, PUT, PATCH, DELETE

REQUEST / RESPONSE
- req.method, req.query, req.body (JSON already parsed), req.headers, req.cookies.
- Reply with res.status(200).json({...}). Send exactly one response.

LIMITS
- 25 s per call, 4 MB request, 6 MB response, 120 calls/min per visitor.
- Only these packages can be imported: @neondatabase/serverless, pg, ws. Nuke does not run npm install.
- Relative imports between my own files are fine.

SECRETS
- Read them from process.env.NAME (set in the project's Environment tab as Server only). Never hard-code keys.
- If the data is simple (a list, notes, settings), do NOT write a function: use NukeData instead.

TASK
Write: <DESCRIBE THE ENDPOINT(S) HERE>
Also show the fetch('/api/...') code for index.html.`;

const PROMPT_FIX = `My project on Nuke is not working. Nuke rules: files are served as a normal website, saved data uses NukeData.get()/NukeData.set(obj) (a helper Nuke injects), backend files live in api/ with export default async function handler(req, res), only @neondatabase/serverless / pg / ws can be imported, paths must be relative.

What I expected: <...>
What happens: <...>
Browser console / response error: <paste here>
Relevant code: <paste here>

Tell me the cause first, then give the corrected full file.`;

function PromptCard({ title, hint, prompt }: { title: string; hint: string; prompt: string }) {
  return (
    <div className="card card-pad stack" style={{ margin: "12px 0" }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div><b style={{ color: "var(--text)" }}>{title}</b><div className="sub" style={{ margin: "2px 0 0" }}>{hint}</div></div>
        <CopyButton text={prompt} label="Copy prompt" />
      </div>
      <pre style={{ maxHeight: 180, overflow: "auto", whiteSpace: "pre-wrap", margin: 0 }}>{prompt}</pre>
    </div>
  );
}

const LIVE_EXAMPLE = `// index.html (script part). Everything saves itself, there is no Save button.
let state = { todos: [] };

NukeData.get().then((d) => { if (d.todos) state = d; render(); });

function change() {
  render();
  NukeData.set(state);          // debounced (400 ms)
}

// Optional: changes made in another tab or on another device appear here within ~3 seconds
NukeData.watch((d) => { state = d; render(); });`;

function DocBody({ id }: { id: DocId }) {
  switch (id) {
    case "start":
      return (
        <>
      <ol>
        <li>Click <b>New project</b>, pick a name. The name becomes your address: <code>yourdomain.com/name</code>.</li>
        <li>Optionally add environment variables right there.</li>
        <li>Add a single HTML file, a folder, a .zip, pasted HTML, or a GitHub repo. A root <code>index.html</code> is required.</li>
        <li>Nuke creates a numbered <b>deployment</b> with logs. A failed deployment never replaces the live site.</li>
      </ol>
      <p>If your upload sits inside a wrapper folder (for example <code>my-site/index.html</code>) or a build folder (<code>dist</code>, <code>build</code>, <code>out</code>, <code>public</code>, <code>docs</code>), Nuke finds the right root automatically and says so in the logs.</p>
        </>
      );
    case "prompts":
      return (
        <>
      <p>Paste one of these into ChatGPT, Claude or Gemini, replace the <code>&lt;...&gt;</code> part with what you want, and upload the files it gives you.</p>
      <PromptCard title="Build a site" hint="Plain HTML/CSS/JS that saves its own data with NukeData." prompt={PROMPT_SITE} />
      <PromptCard title="Write a backend function" hint="An api/ endpoint with the right shape, limits, packages and secrets." prompt={PROMPT_FN} />
      <PromptCard title="Fix a broken project" hint="Gives the AI all Nuke rules plus your error." prompt={PROMPT_FIX} />
        </>
      );
    case "env":
      return (
        <>
      <p>Each variable has a name, a value, an optional <b>note</b> (to remember what it is for) and a visibility:</p>
      <table className="doc-table">
        <thead><tr><th></th><th>Server only (default)</th><th>Public</th></tr></thead>
        <tbody>
          <tr><td>Who can read it</td><td>Only your <code>api/</code> functions</td><td>Anyone who opens the site</td></tr>
          <tr><td>How you read it</td><td><code>process.env.NAME</code> in a function</td><td><code>window.NUKE_ENV.NAME</code> in the browser</td></tr>
          <tr><td>Stored</td><td>Encrypted (AES-256-GCM)</td><td>Encrypted, and copied into each deployed page</td></tr>
          <tr><td>Change applies</td><td>Immediately</td><td>After an automatic redeploy</td></tr>
          <tr><td>Use for</td><td>Database URLs, passwords, API keys</td><td>Public config: API base URL, analytics ID</td></tr>
        </tbody>
      </table>
      <p><b>Important:</b> a static page runs in the visitor&apos;s browser, so a browser can only use a value that was sent to it. That is why real secrets must stay <b>Server only</b> and be used from a function: the browser calls your function, and the function uses the secret on the server.</p>
      <ul>
        <li>Values are never shown in the dashboard list. Use <b>Reveal</b> to check one (you must be logged in).</li>
        <li>Use <b>Paste .env</b> to add many at once. Pasted values start as Server only.</li>
        <li>Encryption uses <code>NUKE_SECRETS_ENCRYPTION_KEY</code>. Set it once and never change it, or saved values cannot be read again. Keep a backup.</li>
        <li>Functions only receive <b>this project&apos;s</b> variables. Nuke&apos;s own settings (<code>NUKE_PASSWORD</code>, its <code>DATABASE_URL</code>) are never passed to them.</li>
      </ul>
        </>
      );
    case "data":
      return (
        <>
      <p>Want a to-do list, notes page or tracker where whatever you type is stored automatically? Every HTML page gets a <code>NukeData</code> helper. The data is kept as one JSON document for the project, and <b>every change is also written into the project&apos;s own <code>data.json</code> file</b> (open the Files tab to see it).</p>
      <pre>{LIVE_EXAMPLE}</pre>
      <table className="doc-table">
        <thead><tr><th>Call</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td><code>NukeData.get()</code></td><td>Returns the saved object, or <code>{"{}"}</code> when nothing is saved yet.</td></tr>
          <tr><td><code>NukeData.set(obj)</code></td><td>Replaces the whole object. Saves about 0.4 s after the last call. <code>NukeData.set(obj, 0)</code> saves right now and returns a promise.</td></tr>
          <tr><td><code>NukeData.watch(cb)</code></td><td>Calls <code>cb(data)</code> when the data changes somewhere else.</td></tr>
        </tbody>
      </table>
      <ul>
        <li><b>Who can use it:</b> projects are public by default, so live data is <b>locked</b> unless you are signed in to Nuke, the site has a <b>password</b>, or you switch on <b>Settings → Live data → Anyone with the link</b>. Do not store secrets in it.</li>
        <li><b>data.json is two-way:</b> if you edit <code>data.json</code> in the Files tab and press Commit &amp; deploy, the page picks up your change (invalid JSON is ignored). Uploading the project again or rolling back never wipes saved data: your live data wins and the file is repaired.</li>
        <li><b>Starting data:</b> put a <code>data.json</code> in your upload. While nothing is saved yet, the page can read it with <code>fetch(&quot;data.json&quot;)</code>.</li>
        <li><b>Compatibility:</b> the same helper is also available as <code>LabData</code>, so pages written for Lab work here unchanged.</li>
        <li><b>Limit:</b> 1 MB per project. For bigger or relational data use a function with a database.</li>
      </ul>
        </>
      );
    case "functions":
      return (
        <>
      <p>Any file inside an <code>api/</code> folder becomes a server-side endpoint, like on Vercel. The files are private: they run, they are never downloadable.</p>
      <pre>{`my-project/
├── index.html          → https://yourdomain.com/my-project/
├── api/
│   ├── tracker.js      → /my-project/api/tracker
│   └── users/index.js  → /my-project/api/users
└── package.json        (optional)`}</pre>
      <p>Your page can call <code>fetch(&quot;/api/tracker&quot;)</code> exactly as it would on Vercel. Nuke automatically sends it to <code>/my-project/api/tracker</code>.</p>
      <pre>{`// api/hello.js
export default async function handler(req, res) {
  // req.method, req.query, req.body (parsed JSON), req.headers, req.cookies
  const key = process.env.MY_SECRET;          // Server only variable
  res.status(200).json({ ok: true, hasKey: Boolean(key) });
}

// Web-standard style also works:
// export async function GET(request) { return Response.json({ hi: 1 }); }`}</pre>
      <ul>
        <li>Supported file types: <code>.js</code>, <code>.mjs</code>, <code>.cjs</code>, <code>.ts</code>. Both <code>import</code> and <code>require</code> work. Relative imports of your own files work.</li>
        <li>Packages you can import: {SUPPORTED_PACKAGES.map((p, i) => <span key={p}>{i ? ", " : ""}<code>{p}</code></span>)}. Nuke does not run <code>npm install</code>. To use another package, bundle it into your file (for example with esbuild) first.</li>
        <li>Limits: 25 seconds per call, 4 MB request body, 6 MB response, 120 calls per minute per visitor.</li>
        <li>Function calls are not logged: Nuke stores no function logs. Errors are never shown to visitors.</li>
      </ul>
        </>
      );
    case "example":
      return (
        <>
      <p>A project with <code>index.html</code>, <code>package.json</code> and <code>api/tracker.js</code> that stores data in Neon:</p>
      <ol>
        <li>In <b>New project</b> (or the Environment tab) add <code>DATABASE_URL</code> and <code>EDIT_PASSWORD</code> as <b>Server only</b>.</li>
        <li>Upload the folder. The deployment log should say <code>Found 1 serverless function(s): api/tracker.js</code>.</li>
        <li>Open the site. Calls to <code>/api/tracker</code> reach your function, which reads <code>process.env.DATABASE_URL</code> on the server. Nothing secret appears in the browser console or page source.</li>
      </ol>
      <pre>{`// api/tracker.js
import { neon } from "@neondatabase/serverless";

export default async function handler(req, res) {
  const sql = neon(process.env.DATABASE_URL);
  if (req.method === "POST") {
    if (req.body?.password !== process.env.EDIT_PASSWORD) return res.status(401).json({ error: "Wrong password" });
    // ...save with sql\`...\`
    return res.json({ saved: true });
  }
  res.json({ rows: await sql\`SELECT 1 AS ok\` });
}`}</pre>
        </>
      );
    case "git":
      return (
        <>
      <p>Choose <b>GitHub</b> when deploying, for example <code>owner/repo</code> (optionally a branch and a folder). Private repos need <code>GITHUB_TOKEN</code> in Nuke&apos;s own environment. In <b>Settings</b>, copy the <b>deploy hook</b> URL and add it as a GitHub webhook to redeploy on every push.</p>
        </>
      );
    case "manage":
      return (
        <>
      <ul>
        <li><b>Files</b> edits the live version. <b>Commit &amp; deploy</b> creates a new deployment.</li>
        <li><b>Deployments</b> lists the last 10 (older ones are deleted automatically). <b>Promote to production</b> rolls back to any successful one.</li>
        <li>Clean URLs: <code>/site/about</code> serves <code>about.html</code> or <code>about/index.html</code>. A <code>404.html</code> is used for missing pages.</li>
        <li>Single-page apps: if no file matches an address without a file extension (for example <code>/home</code> or <code>/sessions/diwali-week</code>) and the project has no <code>404.html</code>, Nuke serves <code>index.html</code> with status 200. Add a <code>404.html</code> to turn this off.</li>
      </ul>
        </>
      );
    case "limits":
      return (
        <>
      <ul>
        <li>1000 files, 32 MB per project, 4 MB per file uploaded from the browser (GitHub import has no per-file limit).</li>
        <li><code>.env*</code> files, keys, <code>.git</code> and <code>node_modules</code> are never published. Put secrets in Environment variables instead.</li>
        <li>Reserved names: dashboard, login, api, docs, new, settings, admin.</li>
      </ul>
        </>
      );
    case "fix":
      return (
        <>
      <table className="doc-table">
        <thead><tr><th>You see</th><th>Why and what to do</th></tr></thead>
        <tbody>
          <tr><td><code>404</code> on <code>/api/something</code></td><td>The <code>api/</code> folder was not deployed or the file name differs. Open the deployment logs: they list every function found. The <code>api</code> folder must be at the project root, next to <code>index.html</code>.</td></tr>
          <tr><td>Env var is <code>undefined</code> in a function</td><td>It must exist in this project&apos;s Environment tab with the exact name. Function output is not stored, so test the call and check the response.</td></tr>
          <tr><td><code>Package &quot;x&quot; is not available</code></td><td>Only the supported packages can be imported. Bundle other code into your file.</td></tr>
          <tr><td>Value shows &quot;cannot decrypt&quot;</td><td><code>NUKE_SECRETS_ENCRYPTION_KEY</code> changed. Restore the old key, or enter the value again.</td></tr>
          <tr><td><code>Live data is locked</code> / 403 on <code>/api/__data</code></td><td>The site is public and live data is off. Sign in to Nuke in the same browser, add a site password, or turn on Settings → Live data.</td></tr>
          <tr><td>Edits on the page do not show in <code>data.json</code></td><td>Reload the Files tab. The file is updated on the first save after the page loads.</td></tr>
          <tr><td>500 from a function</td><td>Function logs are not stored. Reproduce the call and read the response, or run the function code locally.</td></tr>
        </tbody>
      </table>
        </>
      );
  }
}

export function DocAll() {
  return (
    <div className="prose page-transition">
      <div className="page-head">
        <div><h1>Docs</h1><p className="sub">Everything about hosting, secrets and functions.</p></div>
      </div>
      {DOC_SECTIONS.map((s) => (
        <section key={s.id} id={s.id} className="doc-section" aria-labelledby={`${s.id}-h`}>
          <h2 id={`${s.id}-h`}>{s.id === "example" ? "Example: tracker with a database" : s.label}</h2>
          <DocBody id={s.id} />
        </section>
      ))}
    </div>
  );
}