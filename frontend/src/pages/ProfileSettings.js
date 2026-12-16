import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Ban, Bell, Camera, Check, ChevronRight, Database, Laptop, LogOut, Moon, Monitor, Palette, Shield, Sun, User } from "lucide-react";
import { toast } from "react-toastify";
import DevicesPanel from "../components/Settings/DevicesPanel";
import StatusEditor from "../components/Settings/StatusEditor";
import AccountPanel from "../components/Settings/AccountPanel";
import { Alert, Avatar, Button, IconButton, Input, Select, cn, PageCard, PageBody, PageHeader } from "../components/ui";
import { updatePrivacySettings, updateUserProfile } from "../redux/actions/userActions";
import { setAccent, setTheme } from "../redux/actions/themeActions";
import { logout } from "../redux/actions/authActions";
import { useTranslation } from "../i18n";
import { promptInstallApp, subscribeInstallPrompt } from "../utils/pwa";
import {
  disableDesktopAndPushNotifications,
  enableDesktopAndPushNotifications,
  isDesktopNotificationsEnabled,
} from "../services/notificationClient";

const SECTIONS = [
  { value: "profile", labelKey: "settings.secProfile", icon: User },
  { value: "privacy", labelKey: "settings.secPrivacy", icon: Shield },
  { value: "appearance", labelKey: "settings.secAppearance", icon: Palette },
  { value: "devices", labelKey: "settings.secDevices", icon: Laptop },
  { value: "account", labelKey: "settings.secAccount", icon: Database },
];

const THEME_OPTIONS = [
  { value: "light", labelKey: "settings.themeLight", icon: Sun },
  { value: "dark", labelKey: "settings.themeDark", icon: Moon },
  { value: "system", labelKey: "settings.themeSystem", icon: Monitor },
];

// Swatch colours shown in the picker (the real values live in index.css).
const ACCENT_OPTIONS = [
  { value: "vynora", label: "Vynora Indigo", swatch: "#4F46E5" },
  { value: "aurora", label: "Aurora Teal", swatch: "#0D9488" },
  { value: "emerald", label: "Emerald", swatch: "#10b981" },
  { value: "sky", label: "Sky", swatch: "#0ea5e9" },
  { value: "rose", label: "Rose", swatch: "#f43f5e" },
  { value: "amber", label: "Amber", swatch: "#f59e0b" },
];

const ProfileTab = () => {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const { profileLoading } = useSelector((state) => state.users);
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    username: user?.username || "",
    email: user?.email || "",
    phone: user?.phone || "",
    gender: user?.gender || "",
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [password, setPassword] = useState({ next: "", confirm: "" });
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => () => avatarPreview && URL.revokeObjectURL(avatarPreview), [avatarPreview]);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onPickFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    e.target.value = null;
  };

  const save = async (e) => {
    e.preventDefault();

    if (password.next || password.confirm) {
      if (password.next.length < 6) return setPasswordError("Password must be at least 6 characters.");
      if (password.next !== password.confirm) return setPasswordError("Passwords do not match.");
    }
    setPasswordError("");

    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, value));
    if (avatarFile) data.append("avatar", avatarFile);
    if (password.next) data.append("password", password.next);

    const ok = await dispatch(updateUserProfile(data));
    if (ok) {
      setAvatarFile(null);
      setPassword({ next: "", confirm: "" });
    }
  };

  return (
    <form onSubmit={save}>
      <div className="mb-7 flex items-center gap-5">
        <div className="relative">
          <Avatar
            size={88}
            name={user?.username}
            src={avatarPreview ? undefined : user?.avatar}
            rawSrc={avatarPreview || undefined}
          />
          <IconButton
            tone="solid"
            size="sm"
            label="Change photo"
            onClick={() => fileInputRef.current?.click()}
            className="absolute -bottom-1 -right-1 ring-4 ring-surface"
          >
            <Camera size={15} />
          </IconButton>
          <input
            ref={fileInputRef}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/gif,image/webp"
            onChange={onPickFile}
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-ink">
            {user?.firstName} {user?.lastName}
          </p>
          <p className="truncate text-sm text-muted">@{user?.username}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Input label="First name" name="firstName" value={form.firstName} onChange={onChange} />
        <Input label="Last name" name="lastName" value={form.lastName} onChange={onChange} />
        <Input label="Username" name="username" value={form.username} onChange={onChange} />
        <Select label="Gender" name="gender" value={form.gender} onChange={onChange}>
          <option value="">Prefer not to say</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="other">Other</option>
        </Select>
        <Input label="Email" name="email" type="email" value={form.email} onChange={onChange} />
        <Input
          label="Mobile number"
          name="phone"
          type="tel"
          placeholder="+919876543210"
          hint="With country code. You can log in with it."
          value={form.phone}
          onChange={onChange}
        />
      </div>

      <h3 className="mb-1 mt-9 font-semibold text-ink">Change password</h3>
      <p className="mb-4 text-sm text-muted">
        Leave blank to keep your current password. Changing it logs you out of all other devices.
      </p>
      {passwordError && <Alert className="mb-4">{passwordError}</Alert>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          value={password.next}
          onChange={(e) => setPassword({ ...password, next: e.target.value })}
        />
        <Input
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          value={password.confirm}
          onChange={(e) => setPassword({ ...password, confirm: e.target.value })}
        />
      </div>

      <Button type="submit" size="lg" loading={profileLoading} className="mt-8 min-w-[10rem]">
        Save changes
      </Button>
    </form>
  );
};

const AppearanceTab = () => {
  const dispatch = useDispatch();
  const { preference, mode, accent } = useSelector((state) => state.theme);
  const { lang, setLang, languages, t } = useTranslation();
  const [canInstall, setCanInstall] = useState(false);

  useEffect(() => subscribeInstallPrompt(setCanInstall), []);

  return (
    <div className="flex flex-col gap-9">
      <section>
        <h2 className="text-lg font-semibold text-ink">{t("settings.language")}</h2>
        <p className="mb-4 text-sm text-muted">{t("settings.languageHint")}</p>
        <div role="radiogroup" aria-label={t("settings.language")} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {languages.map((item) => {
            const selected = lang === item.code;
            return (
              <button
                key={item.code}
                role="radio"
                aria-checked={selected}
                onClick={() => setLang(item.code)}
                className={cn(
                  "flex items-center justify-between rounded-2xl border-2 p-4 text-left transition",
                  selected ? "border-accent bg-accent/5 text-accent" : "border-line text-ink hover:bg-elevated",
                )}
              >
                <div>
                  <span className="block font-semibold">{item.nativeLabel}</span>
                  <span className="text-xs text-muted">{item.label}</span>
                </div>
                {selected && <Check size={18} />}
              </button>
            );
          })}
        </div>
      </section>

      {canInstall && (
        <section className="flex items-center justify-between gap-4 rounded-2xl border border-line p-4">
          <div>
            <p className="font-semibold text-ink">{t("pwa.install")}</p>
            <p className="text-xs text-muted">Install Vynora on your phone or desktop with offline support.</p>
          </div>
          <Button onClick={() => promptInstallApp()}>{t("pwa.install")}</Button>
        </section>
      )}
      <section>
        <h2 className="text-lg font-semibold text-ink">Theme</h2>
        <p className="mb-4 text-sm text-muted">
          "System" follows your device setting{preference === "system" ? ` (currently ${mode})` : ""}.
        </p>
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {THEME_OPTIONS.map(({ value, labelKey, icon: Icon }) => {
            const selected = preference === value;
            return (
              <button
                key={value}
                role="radio"
                aria-checked={selected}
                onClick={() => dispatch(setTheme(value))}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition",
                  selected ? "border-accent bg-accent/5 text-accent" : "border-line text-ink hover:bg-elevated",
                )}
              >
                <Icon size={20} />
                <span className="flex-1 font-semibold">{t(labelKey)}</span>
                {selected && <Check size={18} />}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink">Accent colour</h2>
        <p className="mb-4 text-sm text-muted">Used for buttons, your messages and highlights.</p>
        <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap gap-3">
          {ACCENT_OPTIONS.map(({ value, label, swatch }) => (
            <button
              key={value}
              role="radio"
              aria-checked={accent === value}
              aria-label={label}
              title={label}
              onClick={() => dispatch(setAccent(value))}
              className={cn(
                "grid h-11 w-11 place-items-center rounded-full ring-offset-2 ring-offset-surface transition",
                accent === value ? "ring-2 ring-ink" : "hover:scale-110",
              )}
              style={{ backgroundColor: swatch }}
            >
              {accent === value && <Check size={18} className="text-white" />}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

const PrivacyTab = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const user = useSelector((state) => state.auth.user);
  const [privacy, setPrivacy] = useState({
    showOnlineStatus: user?.privacy?.showOnlineStatus || "everyone",
    showLastSeen: user?.privacy?.showLastSeen || "everyone",
    sendReadReceipts: user?.privacy?.sendReadReceipts !== false,
  });
  const [dnd, setDnd] = useState({
    enabled: Boolean(user?.privacy?.dnd?.enabled),
    start: user?.privacy?.dnd?.start || "22:00",
    end: user?.privacy?.dnd?.end || "07:00",
  });

  const saveDnd = async (patch) => {
    const next = { ...dnd, ...patch };
    setDnd(next);
    // A cleared time field is not saved until it holds a time again.
    if (!next.start || !next.end) return;
    setSaving(true);
    await dispatch(updatePrivacySettings({ dnd: { ...next, tzOffset: new Date().getTimezoneOffset() } }));
    setSaving(false);
  };
  const [saving, setSaving] = useState(false);
  const [alertsOn, setAlertsOn] = useState(() => isDesktopNotificationsEnabled());

  const savePrivacy = async (patch) => {
    const next = { ...privacy, ...patch };
    setPrivacy(next);
    setSaving(true);
    await dispatch(updatePrivacySettings(next));
    setSaving(false);
  };

  const toggleAlerts = async () => {
    try {
      if (alertsOn) {
        await disableDesktopAndPushNotifications();
        setAlertsOn(false);
        toast.info("Desktop & push notifications turned off.");
      } else {
        const res = await enableDesktopAndPushNotifications();
        setAlertsOn(true);
        toast.success(
          res.push
            ? "Desktop & push notifications enabled!"
            : "Desktop notifications enabled!",
        );
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="text-lg font-semibold text-ink">Privacy</h2>
        <p className="mb-4 text-sm text-muted">
          Control who can see your activity and read ticks.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Who can see when I'm online"
            value={privacy.showOnlineStatus}
            disabled={saving}
            onChange={(e) => savePrivacy({ showOnlineStatus: e.target.value })}
          >
            <option value="everyone">Everyone</option>
            <option value="friends">Friends only</option>
            <option value="nobody">Nobody</option>
          </Select>
          <Select
            label="Who can see my last seen"
            value={privacy.showLastSeen}
            disabled={saving}
            onChange={(e) => savePrivacy({ showLastSeen: e.target.value })}
          >
            <option value="everyone">Everyone</option>
            <option value="friends">Friends only</option>
            <option value="nobody">Nobody</option>
          </Select>
        </div>
        <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-line p-4">
          <div>
            <p className="font-semibold text-ink">Read receipts</p>
            <p className="text-xs text-muted">
              Let people in 1:1 chats see when you have read their messages.
            </p>
          </div>
          <input
            type="checkbox"
            checked={privacy.sendReadReceipts}
            disabled={saving}
            onChange={(e) => savePrivacy({ sendReadReceipts: e.target.checked })}
            className="h-5 w-5 rounded border-line text-accent"
          />
        </label>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink">Do not disturb</h2>
        <p className="mb-4 text-sm text-muted">
          No message alerts during these hours. Messages still arrive, and calls still ring.
        </p>
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-line p-4">
          <p className="font-semibold text-ink">Quiet hours</p>
          <input
            type="checkbox"
            checked={dnd.enabled}
            disabled={saving}
            onChange={(e) => saveDnd({ enabled: e.target.checked })}
            className="h-5 w-5 rounded border-line text-accent"
          />
        </label>
        {dnd.enabled && (
          <div className="mt-3 grid grid-cols-2 gap-4">
            <Input label="From" name="dnd-start" type="time" value={dnd.start} onChange={(e) => saveDnd({ start: e.target.value })} />
            <Input label="To" name="dnd-end" type="time" value={dnd.end} onChange={(e) => saveDnd({ end: e.target.value })} />
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink">Desktop &amp; push notifications</h2>
        <p className="mb-4 text-sm text-muted">
          Receive alerts for new messages and calls even when the tab is in the background.
        </p>
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-line p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent">
              <Bell size={19} />
            </span>
            <div>
              <p className="font-semibold text-ink">
                {alertsOn ? t("settings.alertsOn") : t("settings.alertsOff")}
              </p>
              <p className="text-xs text-muted">
                Browser permission: {typeof Notification !== "undefined" ? Notification.permission : "unavailable"}
              </p>
            </div>
          </div>
          <Button variant={alertsOn ? "outline" : "solid"} onClick={toggleAlerts}>
            {alertsOn ? t("settings.turnOff") : t("settings.enable")}
          </Button>
        </div>
      </section>
    </div>
  );
};

const ProfileSettings = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { t } = useTranslation();

  const requested = params.get("tab");
  const tab = SECTIONS.some((s) => s.value === requested) ? requested : "profile";

  return (
    <PageCard>
      <PageBody>
        <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />

        <div className="flex flex-col gap-5 md:flex-row md:items-start">
          {/* Section menu: a column beside the content, a row on phones. */}
          <nav
            aria-label="Settings sections"
            className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl bg-elevated p-1.5 md:w-52 md:shrink-0 md:flex-col"
          >
            {SECTIONS.map(({ value, labelKey, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-current={tab === value ? "page" : undefined}
                onClick={() => setParams({ tab: value }, { replace: true })}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition",
                  tab === value ? "bg-surface text-accent shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                <Icon size={18} />
                {t(labelKey)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => navigate("/contacts?tab=blocked")}
              className="flex shrink-0 items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-muted transition hover:text-ink"
            >
              <Ban size={18} />
              {t("settings.blockedPeople")}
              <ChevronRight size={16} className="ml-auto hidden md:block" />
            </button>
            <button
              type="button"
              onClick={() => {
                dispatch(logout());
                navigate("/auth");
              }}
              className="flex shrink-0 items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-danger transition hover:bg-danger/10"
            >
              <LogOut size={18} />
              {t("nav.logout")}
            </button>
          </nav>

          <div className="min-w-0 flex-1 rounded-2xl border border-line p-4 sm:rounded-3xl sm:p-6">
            {tab === "profile" && (
              <>
                <StatusEditor />
                <ProfileTab />
              </>
            )}
            {tab === "privacy" && <PrivacyTab />}
            {tab === "appearance" && <AppearanceTab />}
            {tab === "devices" && <DevicesPanel />}
            {tab === "account" && <AccountPanel />}
          </div>
        </div>
      </PageBody>
    </PageCard>
  );
};

export default ProfileSettings;
