import { auth } from "@/auth";
import { isApprovedUser } from "@/lib/access-approval";

export interface EditSession {
  email: string;
  /** 当前用户是否有编辑权限 */
  canEdit: boolean;
}

/**
 * 校验当前请求的登录态与编辑权限。
 * - 未登录:返回 null(canEdit=false)
 * - 已登录:审批通过(EDITOR_EMAILS 管理员 或 Access Requests 表 Approved)即可编辑
 *   (登录入口已拦截未审批用户,此处逻辑与登录一致)
 */
export async function getEditSession(): Promise<EditSession | null> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;

  const canEdit = await isApprovedUser(email);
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
