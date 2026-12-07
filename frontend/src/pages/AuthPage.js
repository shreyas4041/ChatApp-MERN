import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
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
      <div className="flex h-full w-full overflow-hidden md:gap-1.5 md:bg-frame md:p-1.5">
        {/* ---- Form ---- */}
        <section className="no-scrollbar flex min-w-0 flex-1 flex-col overflow-y-auto bg-surface md:rounded-[24px]">
          <header className="safe-top flex items-center justify-between px-5 pt-4 sm:px-8 sm:pt-6">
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
              "mx-auto my-auto w-full animate-fade-up px-5 py-6 sm:px-8",
              tab === "signup" ? "max-w-[520px]" : "max-w-[430px]",
            )}
          >
            <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-ink">
              {tab === "forgot"
                ? t("auth.resetPassword")
                : tab === "login"
                  ? t("auth.welcomeBack")
                  : "Join " + APP_NAME}
            </h1>
            <p className="mb-6 mt-2 text-[15px] text-muted">
              {tab === "forgot"
                ? "We'll help you get back into your account."
                : tab === "login"
                  ? t("auth.loginSubtitle")
                  : t("auth.signupSubtitle")}
            </p>

            {tab !== "forgot" && (
              <Tabs
                fullWidth
                className="mb-6"
                value={tab}
                onChange={switchTab}
                tabs={[
                  { value: "login", label: t("auth.login") },
                  { value: "signup", label: t("auth.signup") },
                ]}
              />
            )}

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
        <aside className="app-backdrop no-scrollbar hidden flex-[0_0_47%] flex-col overflow-y-auto rounded-[24px] p-8 md:flex lg:p-12">
          <div className="mx-auto my-auto w-full max-w-[520px]">
            <h2 className="mb-7 text-3xl font-extrabold leading-[1.15] tracking-tight text-white drop-shadow-sm lg:text-4xl">
              {APP_TAGLINE}
            </h2>
            <Showcase className="mx-auto max-w-[400px] xl:max-w-[480px]" />
          </div>
        </aside>
      </div>
    </div>
  );
};

export default AuthPage;
