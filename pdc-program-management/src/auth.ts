import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isApprovedUser } from "@/lib/access-approval";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // 登录拦截:未审批(且非管理员)的邮箱拒绝登录,跳转 login 页提示
    async signIn({ user }) {
      if (!user?.email) return false;
      const ok = await isApprovedUser(user.email);
      return ok ? true : "/login?error=AccessDenied";
    },
    jwt({ token, user }) {
      if (user?.email) token.email = user.email;
      return token;
    },
    session({ session, token }) {
      if (token.email) session.user.email = token.email as string;
      return session;
    },
  },
});
