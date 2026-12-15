import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, FileText, MessageSquare, Mic, Moon, Sparkles, Sun, Zap } from "lucide-react";
import LoginForm from "../components/Auth/LoginForm";
import RegisterForm from "../components/Auth/RegisterForm";
import ForgotPasswordForm from "../components/Auth/ForgotPasswordForm";
import Showcase from "../components/Auth/Showcase";
import BrandLogo from "../components/layout/BrandLogo";
import { IconButton, Tabs, cn } from "../components/ui";
import { toggleTheme } from "../redux/actions/themeActions";
import { CLEAR_AUTH_ERROR } from "../redux/types";
import { APP_NAME, APP_TAGLINE } from "../config/appConfig";
import { useTranslation } from "../i18n";

const AuthPage = ({ initialMode = null }) => {
  const dispatch = useDispatch();
  const themeMode = useSelector((state) => state.theme.mode);
  const { lang, setLang, languages, t } = useTranslation();
  const [params] = useSearchParams();
  const resetEmail = params.get("email") || "";
  const resetCode = params.get("code") || "";
  const [tab, setTab] = useState(
    initialMode || (resetCode ? "forgot" : "login"),
  );

  const switchTab = (next) => {
    dispatch({ type: CLEAR_AUTH_ERROR });
    setTab(next);
  };

  return (
    <div className="app-viewport flex w-full">
      <div className="flex h-full w-full overflow-hidden md:gap-1.5 md:bg-page md:p-1.5 dark:md:bg-frame">
        {/* ---- Form ---- */}
        <section className="no-scrollbar relative flex min-w-0 flex-1 flex-col overflow-y-auto bg-surface md:rounded-[24px]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-accent/10 blur-3xl"
          />
          <header className="safe-top relative z-10 flex items-center justify-between px-5 pt-4 sm:px-8 sm:pt-6">
            <Link to="/" aria-label={`${APP_NAME} home`}>
              <BrandLogo size={40} />
            </Link>
            <div className="flex items-center gap-2">
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                className="h-9 rounded-xl bg-elevated px-2.5 text-xs font-semibold text-ink outline-none"
              >
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
              <IconButton label="Toggle theme" className="bg-elevated" onClick={() => dispatch(toggleTheme())}>
                {themeMode === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </IconButton>
            </div>
          </header>

          <div
            className={cn(
              "relative z-10 mx-auto my-auto w-full px-5 py-6 sm:px-8",
              tab === "signup" ? "max-w-[500px]" : "max-w-[420px]",
            )}
          >
            <motion.div
              key={`head-${tab}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-ink sm:text-[32px]">
                {tab === "forgot"
                  ? t("auth.resetPassword")
                  : tab === "login"
                    ? t("auth.welcomeBack")
                    : "Join " + APP_NAME}
              </h1>
              <p className="mb-5 mt-1.5 text-sm text-muted sm:text-[15px]">
                {tab === "forgot"
                  ? "We'll help you get back into your account."
                  : tab === "login"
                    ? t("auth.loginSubtitle")
                    : t("auth.signupSubtitle")}
              </p>
            </motion.div>

            {tab !== "forgot" && (
              <Tabs
                fullWidth
                className="mb-5"
                value={tab}
                onChange={switchTab}
                tabs={[
                  { value: "login", label: t("auth.login") },
                  { value: "signup", label: t("auth.signup") },
                ]}
              />
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                {tab === "forgot" ? (
                  <ForgotPasswordForm
                    initialEmail={resetEmail}
                    initialCode={resetCode}
                    onDone={() => switchTab("login")}
                  />
                ) : tab === "login" ? (
                  <LoginForm onForgotPassword={() => switchTab("forgot")} />
                ) : (
                  <RegisterForm />
                )}
              </motion.div>
            </AnimatePresence>

            {tab !== "forgot" && (
              <p className="mt-6 text-center text-sm text-muted">
                {tab === "login" ? "New here? " : "Already have an account? "}
                <button
                  type="button"
                  className="font-bold text-accent hover:underline"
                  onClick={() => switchTab(tab === "login" ? "signup" : "login")}
                >
                  {tab === "login" ? "Create an account" : "Log in"}
                </button>
              </p>
            )}
          </div>
        </section>

        {/* ---- Preview (tablet landscape and up) ---- */}
        <aside className="app-backdrop no-scrollbar relative hidden flex-[0_0_47%] flex-col overflow-hidden rounded-[24px] p-8 md:flex lg:p-12">
          {/* Floating ambient glow orbs & subtle background chat chips */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              className="absolute inset-0 opacity-35"
              style={{
                backgroundImage: "radial-gradient(rgb(var(--accent) / 0.25) 1px, transparent 1px)",
                backgroundSize: "22px 22px",
              }}
            />
            <motion.div
              animate={{ x: [0, 26, -12, 0], y: [0, -24, 14, 0], scale: [1, 1.08, 0.96, 1] }}
              transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -left-16 -top-16 h-72 w-72 rounded-full bg-accent/20 blur-3xl"
            />
            <motion.div
              animate={{ x: [0, -28, 16, 0], y: [0, 22, -16, 0], scale: [1, 0.94, 1.06, 1] }}
              transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -bottom-20 -right-16 h-80 w-80 rounded-full bg-emerald-400/15 blur-3xl"
            />
            {[
              { icon: MessageSquare, text: "#design-sprint", pos: "left-6 top-8", dur: 7, delay: 0 },
              { icon: Mic, text: "Voice · 0:24", pos: "right-8 top-10", dur: 8.5, delay: 0.8 },
              { icon: Sparkles, text: "Translate · EN/HI/GU", pos: "left-10 top-24", dur: 10, delay: 0.3 },
              { icon: FileText, text: "Shared Notes", pos: "right-10 top-28", dur: 9.5, delay: 1.1 },
              { icon: Calendar, text: "Weekly Sync · .ics", pos: "left-8 bottom-10", dur: 9, delay: 0.4 },
              { icon: Zap, text: "Live Huddle · 4", pos: "right-8 bottom-8", dur: 7.5, delay: 1.2 },
            ].map((chip) => {
              const ChipIcon = chip.icon;
              return (
                <motion.span
                  key={chip.text}
                  animate={{ y: [0, -8, 0], opacity: [0.55, 0.85, 0.55] }}
                  transition={{ duration: chip.dur, delay: chip.delay, repeat: Infinity, ease: "easeInOut" }}
                  className={cn(
                    "absolute hidden items-center gap-1.5 rounded-full border border-white/10 bg-surface/70 px-3 py-1 text-[11px] font-medium text-muted shadow-soft backdrop-blur-md lg:inline-flex",
                    chip.pos,
                  )}
                >
                  <ChipIcon size={12} className="shrink-0 text-accent" />
                  {chip.text}
                </motion.span>
              );
            })}
          </div>

          <div className="relative z-10 mx-auto my-auto w-full max-w-[520px]">
            <motion.h2
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="mb-7 text-3xl font-extrabold leading-[1.15] tracking-tight text-white drop-shadow-sm lg:text-4xl"
            >
              {APP_TAGLINE}
            </motion.h2>
            <Showcase className="mx-auto max-w-[400px] xl:max-w-[480px]" />
          </div>
        </aside>
      </div>
    </div>
  );
};

export default AuthPage;
