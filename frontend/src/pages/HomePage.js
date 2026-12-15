import React from "react";
import { motion } from "framer-motion";
import { FADE_UP } from "../utils/motion";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { Laptop, MessageCircle, Moon, Sun, Users, Video } from "lucide-react";
import BrandLogo from "../components/layout/BrandLogo";
import Showcase from "../components/Auth/Showcase";
import { Button, IconButton } from "../components/ui";
import { toggleTheme } from "../redux/actions/themeActions";
import { APP_NAME, APP_TAGLINE } from "../config/appConfig";

const FEATURES = [
  { icon: MessageCircle, title: "Chats", text: "Replies in real time, reactions, voice messages and files." },
  { icon: Video, title: "Calls & meetings", text: "Voice, video and screen sharing in your browser." },
  { icon: Users, title: "Friends & groups", text: "Send requests, make groups and decide who is in." },
  { icon: Laptop, title: "Your devices", text: "See where you are logged in and sign out remotely." },
];

const HomePage = () => {
  const dispatch = useDispatch();
  const themeMode = useSelector((state) => state.theme.mode);

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-page dark:bg-frame md:p-1.5">
        <div className="flex flex-1 flex-col bg-surface md:rounded-[24px]">
          <header className="flex items-center justify-between px-5 py-4 sm:px-8 sm:py-6 lg:px-14">
            <BrandLogo size={40} />
            <div className="flex items-center gap-2">
              <IconButton label="Toggle theme" className="bg-elevated" onClick={() => dispatch(toggleTheme())}>
                {themeMode === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </IconButton>
              <Button as={Link} to="/auth" size="sm">
                Log in
              </Button>
            </div>
          </header>

          <main className="flex flex-1 flex-col px-5 pb-8 sm:px-8 lg:px-14">
            <section className="grid flex-1 items-center gap-10 py-8 md:grid-cols-2 lg:gap-20">
              <motion.div {...FADE_UP}>
                <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl">
                  {APP_TAGLINE}
                </h1>
                <p className="mt-5 max-w-md text-lg text-muted">
                  {APP_NAME} keeps your messages, calls and friends in one place, on every device.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Button as={Link} to="/auth" size="lg">
                    Get started
                  </Button>
                  <Button as={Link} to="/auth" size="lg" variant="soft">
                    I have an account
                  </Button>
                </div>
              </motion.div>
              <motion.div
                {...FADE_UP}
                transition={{ ...FADE_UP.transition, delay: 0.08 }}
                className="app-backdrop grid h-full place-items-center rounded-[28px] p-5 sm:p-8"
              >
                <Showcase className="w-full max-w-[400px] xl:max-w-[480px]" />
              </motion.div>
            </section>

            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map(({ icon: Icon, title, text }, idx) => (
                <motion.article
                  key={title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: 0.1 + idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-3xl bg-elevated p-5"
                >
                  <span className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-accent text-on-accent">
                    <Icon size={21} />
                  </span>
                  <h3 className="mb-1 font-bold text-ink">{title}</h3>
                  <p className="text-sm text-muted">{text}</p>
                </motion.article>
              ))}
            </section>
          </main>
        </div>
    </div>
  );
};

export default HomePage;
