"use client";

import React, { useState } from "react";
import { Lock, UserPlus, X } from "lucide-react";
import { useMandab } from "./MandabContext";

export default function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    hasUsers,
    login,
    setupInitialAdmin,
    lang,
  } = useMandab();

  const [mode, setMode] = useState<"login" | "setup">(hasUsers ? "login" : "setup");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayNameEn, setDisplayNameEn] = useState("");
  const [displayNameAr, setDisplayNameAr] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const activeMode = hasUsers ? "login" : mode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (username.trim().length < 3) {
      setError(
        lang === "ar"
          ? "اسم المستخدم يجب أن يكون 3 أحرف على الأقل."
          : "Username must be at least 3 characters."
      );
      return;
    }
    if (activeMode === "setup" ? password.length < 12 : password.length <= 3) {
      setError(
        lang === "ar"
          ? activeMode === "setup" ? "كلمة المرور الأولية يجب أن تكون 12 حرفاً على الأقل." : "كلمة المرور يجب أن تكون أطول من 3 أحرف."
          : activeMode === "setup" ? "Initial password must be at least 12 characters." : "Password must be longer than 3 characters."
      );
      return;
    }

    setSubmitting(true);
    const res =
      activeMode === "setup"
        ? await setupInitialAdmin({
            username: username.trim(),
            password,
            displayNameEn: displayNameEn.trim() || username.trim(),
            displayNameAr: displayNameAr.trim() || displayNameEn.trim() || username.trim(),
            setupToken,
          })
        : await login(username.trim(), password);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "Authentication failed.");
    } else {
      setPassword("");
      setUsername("");
      setSetupToken("");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={activeMode === "setup" ? "Create Admin Account" : "Sign In"}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md shadow-[var(--shadow-16)] overflow-hidden pb-safe"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {activeMode === "setup"
                ? lang === "ar"
                  ? "إنشاء حساب مدير النظام الأول"
                  : "Create First Admin Account"
                : lang === "ar"
                ? "تسجيل الدخول"
                : "Sign In"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeMode === "setup"
                ? lang === "ar"
                  ? "لا توجد حسابات مسجلة بعد. أنشئ حساب مدير النظام بكلمة مرور من 12 حرفاً على الأقل."
                  : "No accounts exist yet. Create the initial System Admin (password > 3 chars)."
                : lang === "ar"
                ? "سجّل الدخول بحسابك المسجل في قاعدة بيانات SQLite."
                : "Authenticate with your SQLite user account."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label={lang === "ar" ? "إغلاق" : "Close"}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          {!hasUsers && (
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode("setup");
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  activeMode === "setup" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                {lang === "ar" ? "تهيئة حساب المدير" : "Initial Admin Setup"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  activeMode === "login" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                {lang === "ar" ? "دخول" : "Sign In"}
              </button>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {lang === "ar" ? "اسم المستخدم" : "Username"} *
            </label>
            <input
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {lang === "ar" ? "كلمة المرور (أكثر من 3 أحرف)" : "Password (at least 12 characters)"} *
            </label>
            <input
              required
              type="password"
              autoComplete={activeMode === "setup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          {activeMode === "setup" && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "ar" ? "رمز التهيئة الأولية (إذا تم ضبطه على الخادم)" : "Initial Setup Token (if configured on server)"}
                </label>
                <input
                  type="password"
                  autoComplete="off"
                  value={setupToken}
                  onChange={(e) => setSetupToken(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "ar" ? "الاسم (إنجليزي)" : "Display Name (EN)"}
                </label>
                <input
                  value={displayNameEn}
                  onChange={(e) => setDisplayNameEn(e.target.value)}
                  placeholder="Hospital Admin"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "ar" ? "الاسم (عربي)" : "Display Name (AR)"}
                </label>
                <input
                  dir="rtl"
                  value={displayNameAr}
                  onChange={(e) => setDisplayNameAr(e.target.value)}
                  placeholder="مدير النظام"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="h-10 sm:h-9 px-4 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
          >
            {lang === "ar" ? "إلغاء" : "Cancel"}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-4 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {activeMode === "setup" ? <UserPlus className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {activeMode === "setup"
              ? lang === "ar"
                ? "إنشاء الحساب"
                : "Create & Sign In"
              : lang === "ar"
              ? "دخول"
              : "Sign In"}
          </button>
        </div>
      </form>
    </div>
  );
}
