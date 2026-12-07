import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { MapPin, Search, UserCheck } from "lucide-react";
import { toast } from "react-toastify";
import { fetchFriends } from "../../redux/actions/friendRequestActions";
import { Avatar, Button, Input, Modal, Tabs } from "../ui";

const LocationContactModal = ({ open, onClose, initialTab = "location", onSendLocation, onSendContact }) => {
  const dispatch = useDispatch();
  const friends = useSelector((state) => state.users.friends || []);
  const users = useSelector((state) => state.users.users || []);

  const [tab, setTab] = useState(initialTab);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [label, setLabel] = useState("");
  const [locating, setLocating] = useState(false);
  const [contactSearch, setContactSearch] = useState("");

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      dispatch(fetchFriends());
    }
  }, [open, initialTab, dispatch]);

  const detectCurrentLocation = () => {
    if (!navigator.geolocation) {
      return toast.error("Geolocation is not supported in this browser.");
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        if (!label) setLabel("My current location");
        setLocating(false);
      },
      () => {
        toast.error("Could not get your location. You can enter coordinates manually.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const submitLocation = (e) => {
    e.preventDefault();
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      return toast.error("Please provide valid latitude and longitude.");
    }
    onSendLocation({ lat: parsedLat, lng: parsedLng, label: label.trim() });
    onClose();
  };

  const mergedContacts = [...new Map([...friends, ...users].map((u) => [u._id, u])).values()].filter((u) => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username?.toLowerCase().includes(q) ||
      `${u.firstName || ""} ${u.lastName || ""}`.toLowerCase().includes(q)
    );
  });

  return (
    <Modal open={open} onClose={onClose} title="Share in chat" size="sm">
      <Tabs
        fullWidth
        className="mb-4"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "location", label: "Location" },
          { value: "contact", label: "Contact" },
        ]}
      />

      {tab === "location" ? (
        <form onSubmit={submitLocation} className="flex flex-col gap-3">
          <Button
            type="button"
            variant="soft"
            loading={locating}
            startIcon={<MapPin size={16} />}
            onClick={detectCurrentLocation}
          >
            Use my current location
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Latitude"
              placeholder="23.0225"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
            />
            <Input
              label="Longitude"
              placeholder="72.5714"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
            />
          </div>
          <Input
            label="Place label (optional)"
            placeholder="Coffee shop, Office..."
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!lat || !lng}>
              Share location
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <Input
            placeholder="Search contacts..."
            startIcon={<Search size={16} />}
            value={contactSearch}
            onChange={(e) => setContactSearch(e.target.value)}
          />
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {mergedContacts.map((c) => (
              <button
                key={c._id}
                type="button"
                onClick={() => {
                  onSendContact({
                    userId: c._id,
                    username: c.username,
                    firstName: c.firstName,
                    lastName: c.lastName,
                    avatar: c.avatar,
                    email: c.email,
                    phone: c.phone,
                  });
                  onClose();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-elevated"
              >
                <Avatar src={c.avatar} name={c.username} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {c.firstName} {c.lastName}
                  </p>
                  <p className="truncate text-xs text-muted">@{c.username}</p>
                </div>
                <UserCheck size={16} className="text-accent" />
              </button>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
};

export default LocationContactModal;
