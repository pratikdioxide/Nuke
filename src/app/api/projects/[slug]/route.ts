import { guard } from "@/lib/auth";
import { q } from "@/lib/db";
import { getProject } from "@/lib/projects";
import { isBubbleColor, slugError } from "@/lib/shared";
import { MIN_SITE_PASSWORD, hashSitePassword } from "@/lib/site-password";

type Ctx = { params: Promise<{ slug: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const denied = await guard(req);
  if (denied) return denied;
  const project = await getProject((await params).slug);
  if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  const body = await req.json().catch(() => ({}));

  // Pin and password changes are saved on their own (they do not touch the name or URL).
  if (typeof body.pinned === "boolean") await q("UPDATE nuke_projects SET pinned=$1 WHERE id=$2", [body.pinned, project.id]);
  if (body.sitePassword === null) {
    await q("UPDATE nuke_projects SET site_password=NULL WHERE id=$1", [project.id]);
  } else if (body.sitePassword !== undefined) {
    if (typeof body.sitePassword !== "string" || body.sitePassword.length < MIN_SITE_PASSWORD || body.sitePassword.length > 200) {
      return Response.json({ error: `Use a password of ${MIN_SITE_PASSWORD}-200 characters.` }, { status: 400 });
    }
    await q("UPDATE nuke_projects SET site_password=$1 WHERE id=$2", [hashSitePassword(body.sitePassword), project.id]);
  }
  // Live data access: true = anyone with the link can read and change the project's live data.
  if (typeof body.dataPublic === "boolean") await q("UPDATE nuke_projects SET data_public=$1 WHERE id=$2", [body.dataPublic, project.id]);
  // Bubble color: a #rrggbb string, or null for the default look.
  if (body.bubbleColor === null) {
    await q("UPDATE nuke_projects SET bubble_color=NULL WHERE id=$1", [project.id]);
  } else if (body.bubbleColor !== undefined) {
    if (!isBubbleColor(body.bubbleColor)) return Response.json({ error: "Pick a valid color." }, { status: 400 });
    await q("UPDATE nuke_projects SET bubble_color=$1 WHERE id=$2", [body.bubbleColor.toLowerCase(), project.id]);
  }
  if (!("name" in body) && !("slug" in body) && !("hideFromLanding" in body)) return Response.json({ ok: true });

  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 80) : project.name;
  const slug = typeof body.slug === "string" && body.slug.trim() ? body.slug.trim().toLowerCase() : project.slug;
  const hideFromLanding = typeof body.hideFromLanding === "boolean" ? body.hideFromLanding : null;
  if (slug !== project.slug) {
    const bad = slugError(slug);
    if (bad) return Response.json({ error: bad }, { status: 400 });
  }
  try {
    const rows = await q<{ hide_from_landing: boolean }>(
      "UPDATE nuke_projects SET name=$1, slug=$2, hide_from_landing=COALESCE($3::boolean, hide_from_landing), updated_at=NOW() WHERE id=$4 RETURNING hide_from_landing",
      [name, slug, hideFromLanding, project.id],
    );
    return Response.json({ slug, hideFromLanding: rows[0]?.hide_from_landing ?? project.hide_from_landing });
  } catch (e: any) {
    if (e.code === "23505") return Response.json({ error: "That URL name is already taken." }, { status: 409 });
    return Response.json({ error: "Could not save." }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const denied = await guard(req);
  if (denied) return denied;
  await q("DELETE FROM nuke_projects WHERE slug=$1", [(await params).slug]);
  return Response.json({ ok: true });
}