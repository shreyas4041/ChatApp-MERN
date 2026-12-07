import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { formatDistanceToNowStrict } from "date-fns";
import { Laptop, LogOut, Smartphone, Tablet } from "lucide-react";
import { fetchSessions, revokeOtherSessions, revokeSession } from "../../redux/actions/sessionActions";
import { Alert, Button, Chip, IconButton, Spinner, cn } from "../ui";

const DeviceIcon = ({ type }) => {
  const Icon = type === "mobile" ? Smartphone : type === "tablet" ? Tablet : Laptop;
  return <Icon size={22} />;
};

// Lists every device the account is logged in on and lets the user sign out
// of any of them remotely.
const DevicesPanel = () => {
  const dispatch = useDispatch();
  const { sessions, loading, error } = useSelector((state) => state.sessions);

  useEffect(() => {
    dispatch(fetchSessions());
  }, [dispatch]);

  const others = sessions.filter((s) => !s.isCurrent);

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-ink">Logged-in devices</h2>
          <p className="text-sm text-muted">
            These devices are signed in to your account. Log out any you don't recognise.
          </p>
        </div>
        <Button
          variant="danger-outline"
          size="sm"
          disabled={others.length === 0}
          onClick={() => window.confirm("Log out of all other devices?") && dispatch(revokeOtherSessions())}
        >
          Log out all other devices
        </Button>
      </div>

      {error && <Alert className="mb-4">{error}</Alert>}

      {loading && sessions.length === 0 ? (
        <div className="grid place-items-center py-12 text-accent">
          <Spinner size={28} />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {sessions.map((session) => (
            <li
              key={session._id}
              className={cn(
                "flex items-center gap-4 rounded-2xl border p-4",
                session.isCurrent ? "border-accent/50 bg-accent/5" : "border-line",
              )}
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <DeviceIcon type={session.deviceType} />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold text-ink">{session.deviceName}</p>
                  {session.isCurrent && (
                    <Chip tone="accent" className="!h-5 !px-2 text-[11px]">
                      This device
                    </Chip>
                  )}
                </div>
                <p className="truncate text-xs text-muted">
                  {session.ip ? `${session.ip} · ` : ""}
                  {session.isCurrent
                    ? "Active now"
                    : `Last active ${formatDistanceToNowStrict(new Date(session.lastActiveAt), { addSuffix: true })}`}
                </p>
                <p className="text-xs text-faint">
                  Signed in {new Date(session.createdAt).toLocaleDateString()}
                </p>
              </div>

              {!session.isCurrent && (
                <IconButton
                  tone="danger"
                  label={`Log out ${session.deviceName}`}
                  onClick={() => window.confirm(`Log out ${session.deviceName}?`) && dispatch(revokeSession(session._id))}
                >
                  <LogOut size={19} />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default DevicesPanel;
