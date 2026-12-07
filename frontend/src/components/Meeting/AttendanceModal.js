import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { Download } from "lucide-react";
import { fetchAttendance } from "../../redux/actions/meetingActions";
import { attendanceCsv, formatDuration } from "../../utils/attendance";
import { saveBlob } from "../../utils/chat";
import { Avatar, Button, Modal, Spinner } from "../ui";

const time = (date) => new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const AttendanceModal = ({ meeting, onClose }) => {
  const dispatch = useDispatch();
  const [data, setData] = useState(undefined);

  useEffect(() => {
    let alive = true;
    setData(undefined);
    dispatch(fetchAttendance(meeting.code)).then((result) => alive && setData(result));
    return () => {
      alive = false;
    };
  }, [meeting.code, dispatch]);

  const download = () =>
    saveBlob(new Blob([attendanceCsv(data.people)], { type: "text/csv" }), `attendance-${meeting.code}.csv`);

  return (
    <Modal
      open
      onClose={onClose}
      title="Attendance"
      size="sm"
      mobileFull={false}
      footer={
        data?.people.length > 0 && (
          <Button variant="soft" startIcon={<Download size={16} />} onClick={download}>
            Download CSV
          </Button>
        )
      }
    >
      <p className="mb-3 truncate text-sm font-semibold text-ink">{meeting.title}</p>
      {data === undefined ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : !data?.people.length ? (
        <p className="text-sm text-muted">Nobody has joined this meeting yet.</p>
      ) : (
        <ul className="space-y-3">
          {data.people.map((person) => (
            <li key={person.user} className="flex items-start gap-3">
              <Avatar name={person.username} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">
                  {person.username}
                  {person.inMeeting && <span className="ml-2 text-xs text-success">in the meeting</span>}
                </p>
                <p className="text-xs text-muted">
                  {person.sessions
                    .map((s) => `${time(s.joinedAt)}–${s.leftAt ? time(s.leftAt) : "now"}`)
                    .join(", ")}
                </p>
              </div>
              <span className="shrink-0 text-sm text-ink">{formatDuration(person.totalSeconds)}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

export default AttendanceModal;
