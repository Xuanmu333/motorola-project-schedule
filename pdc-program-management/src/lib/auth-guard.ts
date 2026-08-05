import { auth } from "@/auth";

export interface EditSession {
  email: string;
  /** 当前用户是否有编辑权限 */
  canEdit: boolean;
}

/**
 * 校验当前请求的登录态与编辑权限。
 * - 未登录:返回 null(canEdit=false)
 * - 已登录:根据 EDITOR_EMAILS 白名单判定可编辑
 *   - EDITOR_EMAILS 为空 → 所有登录用户可编辑
 *   - 否则仅白名单内邮箱可编辑
 */
export async function getEditSession(): Promise<EditSession | null> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;

  const allowlist = (process.env.EDITOR_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const canEdit =
    allowlist.length === 0 || allowlist.includes(email.toLowerCase());
  return { email, canEdit };
}

/** API 路由用:要求已登录且有编辑权限,否则返回 401/403 响应 */
export async function requireEditor(): Promise<
  | { ok: true; session: EditSession }
  | { ok: false; response: Response }
> {
  const session = await getEditSession();
  if (!session) {
    return {
      ok: false,
      response: Response.json({ error: "未登录,请先登录" }, { status: 401 }),
    };
  }
  if (!session.canEdit) {
    return {
      ok: false,
      response: Response.json(
        { error: `无编辑权限(${session.email})` },
        { status: 403 },
      ),
    };
  }
  return { ok: true, session };
}
