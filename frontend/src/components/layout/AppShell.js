import React, { useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  Bell,
  Download,
  Laptop,
  LogOut,
  MessageCircle,
  Moon,
  Phone,
  Settings,
  Shield,
  Sun,
  User,
  Users,
  Video,
  WifiOff,
} from "lucide-react";
import { BrandMark } from "./BrandLogo";
import NotificationList from "./NotificationList";
import QuickSwitcher from "./QuickSwitcher";
import { logout } from "../../redux/actions/authActions";
import { toggleTheme } from "../../redux/actions/themeActions";
import { useBreakpoints, default as useMediaQuery } from "../../hooks/useMediaQuery";
import { useTranslation } from "../../i18n";
import { promptInstallApp, subscribeInstallPrompt } from "../../utils/pwa";
import { Avatar, Indicator, Menu, MenuDivider, MenuItem, cn } from "../ui";

const NAV_ITEMS = [
  { labelKey: "nav.chats", path: "/chat", icon: MessageCircle },
  { labelKey: "nav.calls", path: "/calls", icon: Phone },
  { labelKey: "nav.meet", path: "/meetings", icon: Video },
  { labelKey: "nav.people", path: "/contacts", icon: Users },
];

// One entry of the dark side rail: icon over a small label.
const RailItem = ({ label, icon: Icon, selected, badge, compact, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className={cn(
      "flex w-[64px] flex-col items-center rounded-xl transition",
      compact ? "gap-0.5 py-1.5 text-[10px]" : "gap-1 py-2 text-[11px]",
      "font-medium",
      selected ? "bg-white/10 text-white" : "text-white/45 hover:bg-white/5 hover:text-white/80",
    )}
  >
    <Indicator count={badge}>
      <Icon size={compact ? 17 : 20} strokeWidth={selected ? 2.4 : 2} />
    </Indicator>
    <span className="max-w-full truncate px-1">{label}</span>
  </button>
);

const AppShell = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  // >= md (900px): vertical rail. Below: bottom tab bar.
  const { isSplit: isDesktop } = useBreakpoints();
  const isShort = useMediaQuery("(max-height: 540px)");

  const { user } = useSelector((state) => state.auth);
  const themeMode = useSelector((state) => state.theme.mode);
  const unreadNotifications = useSelector((state) => state.notifications.unreadCount);
  const pendingRequests = useSelector((state) => state.users.pendingRequests?.length || 0);
  const missedCalls = useSelector((state) => state.callHistory.unseenMissed);
  const activeConversation = useSelector((state) => state.chat.activeConversation);

  const [notificationAnchor, setNotificationAnchor] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [canInstall, setCanInstall] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );
  const { t } = useTranslation();

  useEffect(() => {
    const unsub = subscribeInstallPrompt(setCanInstall);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      unsub();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // On phones an open conversation is a full-screen view: hide the tab bar.
  const inFullScreenChat =
    !isDesktop && location.pathname === "/chat" && Boolean(activeConversation);

  const activePath = useMemo(() => {
    const match = NAV_ITEMS.find((item) => location.pathname.startsWith(item.path));
    if (match) return match.path;
    return location.pathname.startsWith("/profile") ? "/profile" : null;
  }, [location.pathname]);

  const handleLogout = () => {
    dispatch(logout());
    navigate("/auth");
  };

  const badgeFor = (path) =>
    path === "/contacts" ? pendingRequests : path === "/calls" ? missedCalls : 0;

  const accountMenu = (
    <Menu
      open={Boolean(menuAnchor)}
      anchorEl={menuAnchor}
      onClose={() => setMenuAnchor(null)}
      placement={isDesktop ? "right-end" : "top-end"}
    >
      <div className="flex items-center gap-3 px-3 py-2.5">
        <Avatar src={user?.avatar} name={user?.username} size={40} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">
            {user?.firstName} {user?.lastName}
          </p>
          <p className="truncate text-xs text-muted">@{user?.username}</p>
        </div>
      </div>
      <MenuDivider />
      <MenuItem icon={<User size={18} />} onClick={() => navigate("/profile")}>
        Profile &amp; settings
      </MenuItem>
      <MenuItem icon={<Laptop size={18} />} onClick={() => navigate("/profile?tab=devices")}>
        Logged-in devices
      </MenuItem>
      {user?.role === "admin" && (
        <MenuItem icon={<Shield size={18} />} onClick={() => navigate("/admin")}>
          Admin console
        </MenuItem>
      )}
      <MenuItem
        icon={themeMode === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        onClick={() => dispatch(toggleTheme())}
        keepOpen
      >
        {themeMode === "dark" ? "Light theme" : "Dark theme"}
      </MenuItem>
      {canInstall && (
        <MenuItem icon={<Download size={18} />} onClick={() => promptInstallApp()}>
          {t("pwa.install")}
        </MenuItem>
      )}
      <MenuDivider />
      <MenuItem icon={<LogOut size={18} />} danger onClick={handleLogout}>
        {t("nav.logout")}
      </MenuItem>
    </Menu>
  );

  return (
    <div className={cn("app-viewport w-full overflow-hidden", !isDesktop && "bg-canvas")}>
      <div
        className={cn(
          "flex h-full w-full overflow-hidden",
          isDesktop
            ? "flex-row bg-page p-1.5 dark:bg-frame"
            : "flex-col",
        )}
      >
        {/* ===== Rail: tablets (landscape) and desktops ===== */}
        {isDesktop && (
          <nav
            aria-label="Main navigation"
            className={cn(
              "no-scrollbar mr-1.5 flex w-[70px] shrink-0 flex-col items-center overflow-y-auto rounded-2xl bg-frame",
              isShort ? "gap-0.5 py-1.5" : "gap-1 py-3",
            )}
          >
            <BrandMark size={isShort ? 32 : 40} className={isShort ? "mb-1.5 shrink-0" : "mb-4 shrink-0"} />

            {NAV_ITEMS.map(({ labelKey, path, icon }) => (
              <RailItem
                key={path}
                label={t(labelKey)}
                icon={icon}
                badge={badgeFor(path)}
                selected={activePath === path}
                compact={isShort}
                onClick={() => navigate(path)}
              />
            ))}
            <RailItem
              label={t("nav.alerts")}
              icon={Bell}
              badge={unreadNotifications}
              selected={Boolean(notificationAnchor)}
              compact={isShort}
              onClick={(e) => setNotificationAnchor(e.currentTarget)}
            />

            <div className={cn("h-px w-9 shrink-0 bg-white/10", isShort ? "my-1" : "my-2")} />

            <RailItem
              label={t("nav.settings")}
              icon={Settings}
              selected={activePath === "/profile"}
              compact={isShort}
              onClick={() => navigate("/profile")}
            />
            {user?.role === "admin" && (
              <RailItem
                label={t("nav.admin")}
                icon={Shield}
                selected={location.pathname.startsWith("/admin")}
                compact={isShort}
                onClick={() => navigate("/admin")}
              />
            )}
            <RailItem
              label={themeMode === "dark" ? "Light" : "Dark"}
              icon={themeMode === "dark" ? Sun : Moon}
              compact={isShort}
              onClick={() => dispatch(toggleTheme())}
            />
            {canInstall && (
              <RailItem
                label={t("pwa.install")}
                icon={Download}
                compact={isShort}
                onClick={() => promptInstallApp()}
              />
            )}

            <div className="min-h-2 flex-1" />

            <button
              type="button"
              aria-label="Account menu"
              onClick={(e) => setMenuAnchor(e.currentTarget)}
              className="mb-1 rounded-2xl transition hover:opacity-80"
            >
              <Avatar src={user?.avatar} name={user?.username} size={40} />
            </button>
            <RailItem label={t("nav.logout")} icon={LogOut} onClick={handleLogout} />
          </nav>
        )}

        {/* ===== Routed page ===== */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 overflow-hidden">
          {isOffline && (
            <div className="flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-warn/15 px-3 py-1.5 text-xs font-medium text-ink">
              <WifiOff size={14} className="shrink-0 text-warn" />
              <span>{t("pwa.offline")}</span>
            </div>
          )}
          <div className="flex min-h-0 min-w-0 flex-1 gap-1.5 overflow-hidden">
            <Outlet />
          </div>
        </main>

        {/* ===== Phones and portrait tablets: bottom tab bar ===== */}
        {!isDesktop && !inFullScreenChat && (
          <nav
            aria-label="Main navigation"
            className="safe-bottom shrink-0 border-t border-line bg-surface/95 backdrop-blur"
          >
            <div className="flex h-16 items-stretch justify-around px-1">
              {NAV_ITEMS.map(({ labelKey, path, icon: Icon }) => {
                const selected = activePath === path;
                return (
                  <button
                    key={path}
                    onClick={() => navigate(path)}
                    className={cn(
                      "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition",
                      selected ? "text-accent" : "text-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-7 w-12 place-items-center rounded-full transition",
                        selected && "bg-accent/12",
                      )}
                    >
                      <Indicator count={badgeFor(path)}>
                        <Icon size={22} />
                      </Indicator>
                    </span>
                    {t(labelKey)}
                  </button>
                );
              })}
              <button
                onClick={(e) => setNotificationAnchor(e.currentTarget)}
                className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-semibold text-muted"
              >
                <span className="grid h-7 w-12 place-items-center">
                  <Indicator count={unreadNotifications}>
                    <Bell size={22} />
                  </Indicator>
                </span>
                {t("nav.alerts")}
              </button>
              <button
                onClick={(e) => setMenuAnchor(e.currentTarget)}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-semibold",
                  activePath === "/profile" ? "text-accent" : "text-muted",
                )}
              >
                <span className="grid h-7 w-12 place-items-center">
                  <Avatar src={user?.avatar} name={user?.username} size={26} />
                </span>
                {t("nav.me")}
              </button>
            </div>
          </nav>
        )}

        {accountMenu}
        <QuickSwitcher />

        <NotificationList
          open={Boolean(notificationAnchor)}
          anchorEl={notificationAnchor}
          onClose={() => setNotificationAnchor(null)}
          placement={isDesktop ? "right-start" : "top-end"}
        />
      </div>
    </div>
  );
};

export default AppShell;
