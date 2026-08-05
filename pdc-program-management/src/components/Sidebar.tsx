"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signIn, signOut } from "next-auth/react";
import { motion } from "framer-motion";

const NAV_ITEMS = [
  { href: "/roadmap", label: "Roadmap" },
  { href: "/schedule", label: "Schedule" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const user = session?.user;

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-gray-200 bg-white">
      {/* Logo */}
      <div className="px-5 py-6">
        <p className="text-sm font-semibold tracking-wide text-gray-900">
          PDC Program Management
        </p>
        <p className="mt-0.5 text-[11px] text-gray-400">Motorola</p>
      </div>

      {/* 导航 */}
      <nav className="flex-1 px-3">
        {NAV_ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href}>
              <motion.div
                whileTap={{ scale: 0.97 }}
                className={`relative mb-1 rounded-lg px-3 py-2 text-sm font-medium ${
                  active
                    ? "text-[#0a84ff]"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active"
                    transition={{ type: "spring", stiffness: 300, damping: 28 }}
                    className="absolute inset-0 rounded-lg bg-[#0a84ff]/10"
                  />
                )}
                <span className="relative">{item.label}</span>
              </motion.div>
            </Link>
          );
        })}
      </nav>

      {/* 登录状态 */}
      <div className="border-t border-gray-100 p-4">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-gray-700">
                {user.email}
              </p>
              <button
                onClick={() => signOut()}
                className="mt-0.5 text-[11px] text-gray-400 hover:text-gray-600"
              >
                退出登录
              </button>
            </div>
            <span className="shrink-0 rounded-full bg-[#0a84ff]/10 px-2 py-0.5 text-[10px] font-medium text-[#0a84ff]">
              已登录
            </span>
          </div>
        ) : (
          <button
            onClick={() => signIn("google")}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            使用 Google 登录
          </button>
        )}
      </div>
    </aside>
  );
}
