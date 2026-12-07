import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import { formatDistanceToNowStrict } from "date-fns";
import {
  Ban,
  Check,
  Clock,
  Inbox,
  MessageCircle,
  MoreVertical,
  Phone,
  Search,
  ShieldOff,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  Avatar,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  Menu,
  MenuItem,
  PageBody,
  PageCard,
  PageHeader,
  Spinner,
  Tabs,
} from "../components/ui";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  fetchFriends,
  fetchPendingRequests,
  fetchSentRequests,
  sendFriendRequest,
  unfriendUser,
} from "../redux/actions/friendRequestActions";
import { blockUser, fetchBlockedUsers, searchPeople, unblockUser } from "../redux/actions/userActions";
import { accessOrCreateConversation, setActiveConversation } from "../redux/actions/chatActions";
import { initiateCallAction } from "../redux/actions/callActions";
import { CLEAR_PEOPLE_SEARCH } from "../redux/types";

const TABS = ["friends", "requests", "find", "blocked"];

const fullName = (person) => `${person?.firstName || ""} ${person?.lastName || ""}`.trim();

const ago = (date) => (date ? formatDistanceToNowStrict(new Date(date), { addSuffix: true }) : "");

const Grid = ({ children }) => (
  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{children}</ul>
);

// One person as a card: who they are on top, what you can do underneath.
const PersonCard = ({ person, presence, note, corner, children }) => (
  <li className="flex animate-fade-in flex-col gap-4 rounded-3xl bg-elevated p-4">
    <div className="flex items-start gap-3">
      <Avatar src={person?.avatar} name={person?.username} presence={presence} size={52} />
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="truncate font-bold text-ink">{person?.username || "Unknown user"}</p>
        {fullName(person) && fullName(person) !== person?.username && (
          <p className="truncate text-[13px] text-muted">{fullName(person)}</p>
        )}
        <p className="truncate text-xs text-faint">{note}</p>
      </div>
      {corner}
    </div>
    <div className="flex items-center gap-2">{children}</div>
  </li>
);

const SectionTitle = ({ children, count }) => (
  <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
    {children}
    <span className="rounded-full bg-elevated px-2 py-0.5 text-xs text-muted">{count}</span>
  </h2>
);

const ContactsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const currentUser = useSelector((s) => s.auth.user);
  const { friends, pendingRequests, sentRequests, blockedProfiles, blockedUsers, search } = useSelector(
    (s) => s.users,
  );

  const requested = params.get("tab");
  const tab = TABS.includes(requested) ? requested : "friends";
  const setTab = (value) => setParams(value === "friends" ? {} : { tab: value }, { replace: true });

  const [filter, setFilter] = useState("");
  const [keyword, setKeyword] = useState("");
  const [busy, setBusy] = useState(null); // id of the card whose action is running
  const [confirm, setConfirm] = useState(null);
  const [menu, setMenu] = useState(null); // { anchor, friend }

  useEffect(() => {
    dispatch(fetchFriends());
    dispatch(fetchPendingRequests());
    dispatch(fetchSentRequests());
    dispatch(fetchBlockedUsers());
    return () => dispatch({ type: CLEAR_PEOPLE_SEARCH });
  }, [dispatch]);

  // Search as you type, after a short pause.
  useEffect(() => {
    const term = keyword.trim();
    if (!term) {
      dispatch({ type: CLEAR_PEOPLE_SEARCH });
      return undefined;
    }
    const id = setTimeout(() => dispatch(searchPeople(term)), 400);
    return () => clearTimeout(id);
  }, [keyword, dispatch]);

  const run = async (id, action) => {
    setBusy(id);
    try {
      await dispatch(action);
    } finally {
      setBusy(null);
    }
  };

  const startChat = useCallback(
    async (friend) => {
      const conversation = await dispatch(accessOrCreateConversation(friend._id));
      if (conversation?._id) {
        dispatch(setActiveConversation(conversation));
        navigate("/chat");
      }
    },
    [dispatch, navigate],
  );

  const call = (friend, type) => dispatch(initiateCallAction(friend, currentUser, type));

  const askRemove = (friend) =>
    setConfirm({
      title: `Remove ${friend.username}?`,
      message: "You will no longer be friends. Your chat history stays.",
      label: "Remove",
      run: () => dispatch(unfriendUser(friend._id)),
    });

  const askBlock = (person) =>
    setConfirm({
      title: `Block ${person.username}?`,
      message: "They won't be able to message you, call you or send requests. You can unblock them later.",
      label: "Block",
      run: () => dispatch(blockUser(person._id)),
    });

  const friendList = useMemo(() => {
    const term = filter.trim().toLowerCase();
    return (friends || [])
      .filter((f) => !term || `${f.username} ${fullName(f)}`.toLowerCase().includes(term))
      .sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));
  }, [friends, filter]);

  const onlineCount = (friends || []).filter((f) => f.online).length;
  const received = pendingRequests || [];

  // How I am related to someone in the search results.
  const relationOf = (person) => {
    if (blockedUsers.includes(person._id)) return { type: "blocked" };
    if ((friends || []).some((f) => f._id === person._id)) return { type: "friend" };
    const incoming = received.find((r) => r.sender?._id === person._id);
    if (incoming) return { type: "incoming", request: incoming };
    const outgoing = sentRequests.find((r) => r.receiver?._id === person._id);
    if (outgoing) return { type: "outgoing", request: outgoing };
    return { type: "none" };
  };

  const incomingButtons = (request) => (
    <>
      <Button
        size="sm"
        className="flex-1"
        loading={busy === request._id}
        startIcon={<Check size={15} />}
        onClick={() => run(request._id, acceptFriendRequest(request._id))}
      >
        Accept
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="flex-1 bg-surface"
        disabled={busy === request._id}
        startIcon={<X size={15} />}
        onClick={() => run(request._id, declineFriendRequest(request._id))}
      >
        Decline
      </Button>
    </>
  );

  const cancelButton = (request) => (
    <Button
      size="sm"
      variant="outline"
      className="flex-1 bg-surface"
      loading={busy === request._id}
      startIcon={<X size={15} />}
      onClick={() => run(request._id, cancelFriendRequest(request._id))}
    >
      Cancel request
    </Button>
  );

  const resultCard = (person) => {
    const relation = relationOf(person);
    const note = {
      blocked: "Blocked",
      friend: "Already your friend",
      incoming: "Sent you a friend request",
      outgoing: "Waiting for a reply",
      none: person.status?.text || (person.online ? "Online" : "Offline"),
    }[relation.type];

    return (
      <PersonCard key={person._id} person={person} presence={person.online ? "online" : "offline"} note={note}>
        {relation.type === "none" && (
          <Button
            size="sm"
            className="flex-1"
            loading={busy === person._id}
            startIcon={<UserPlus size={15} />}
            onClick={() => run(person._id, sendFriendRequest(person._id))}
          >
            Add friend
          </Button>
        )}
        {relation.type === "incoming" && incomingButtons(relation.request)}
        {relation.type === "outgoing" && cancelButton(relation.request)}
        {relation.type === "friend" && (
          <Button size="sm" variant="soft" className="flex-1" startIcon={<MessageCircle size={15} />} onClick={() => startChat(person)}>
            Message
          </Button>
        )}
        {relation.type === "blocked" && (
          <Button size="sm" variant="outline" className="flex-1 bg-surface" onClick={() => dispatch(unblockUser(person._id))}>
            Unblock
          </Button>
        )}
      </PersonCard>
    );
  };

  return (
    <PageCard>
      <PageBody>
        <PageHeader
          title="People"
          subtitle={`${friends?.length || 0} friends · ${onlineCount} online`}
          actions={
            tab !== "find" && (
              <Button startIcon={<UserPlus size={17} />} onClick={() => setTab("find")}>
                Add friend
              </Button>
            )
          }
        />

        <Tabs
          className="mb-6"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "friends", label: "Friends", icon: <Users size={16} className="hidden sm:block" /> },
            { value: "requests", label: "Requests", badge: received.length, icon: <Inbox size={16} className="hidden sm:block" /> },
            { value: "find", label: "Find", icon: <Search size={16} className="hidden sm:block" /> },
            { value: "blocked", label: "Blocked", icon: <Ban size={16} className="hidden sm:block" /> },
          ]}
        />

        {tab === "friends" && (
          <>
            {/* New requests are surfaced here too, so they are not missed. */}
            {received.length > 0 && (
              <button
                type="button"
                onClick={() => setTab("requests")}
                className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-orange/10 px-4 py-3 text-left transition hover:bg-orange/15"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-orange text-white">
                  <UserPlus size={17} />
                </span>
                <span className="flex-1 text-sm font-semibold text-ink">
                  {received.length === 1
                    ? `${received[0].sender?.username} wants to be your friend`
                    : `${received.length} people want to be your friend`}
                </span>
                <span className="text-sm font-semibold text-orange">Review</span>
              </button>
            )}

            {(friends || []).length === 0 ? (
              <EmptyState icon={<UserPlus size={24} />} title="No friends yet">
                Press “Add friend” to search by name, email or mobile number.
              </EmptyState>
            ) : (
              <>
                <Input
                  placeholder="Search your friends"
                  aria-label="Search your friends"
                  startIcon={<Search size={17} />}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  wrapperClassName="mb-4"
                />
                {friendList.length === 0 ? (
                  <EmptyState icon={<Search size={24} />} title="No friend matches that" />
                ) : (
                  <Grid>
                    {friendList.map((friend) => (
                      <PersonCard
                        key={friend._id}
                        person={friend}
                        presence={friend.online ? "online" : "offline"}
                        note={friend.status?.text || (friend.online ? "Online" : friend.lastSeen ? `Seen ${ago(friend.lastSeen)}` : "Offline")}
                        corner={
                          <IconButton
                            size="sm"
                            label={`More options for ${friend.username}`}
                            onClick={(e) => setMenu({ anchor: e.currentTarget, friend })}
                          >
                            <MoreVertical size={17} />
                          </IconButton>
                        }
                      >
                        <Button size="sm" className="flex-1" startIcon={<MessageCircle size={15} />} onClick={() => startChat(friend)}>
                          Message
                        </Button>
                        <IconButton size="sm" label="Voice call" className="bg-surface !text-accent" onClick={() => call(friend, "audio")}>
                          <Phone size={16} />
                        </IconButton>
                        <IconButton size="sm" label="Video call" className="bg-surface !text-accent" onClick={() => call(friend, "video")}>
                          <Video size={16} />
                        </IconButton>
                      </PersonCard>
                    ))}
                  </Grid>
                )}
              </>
            )}
          </>
        )}

        {tab === "requests" && (
          <div className="flex flex-col gap-8">
            <section>
              <SectionTitle count={received.length}>Received</SectionTitle>
              {received.length === 0 ? (
                <p className="rounded-2xl bg-elevated px-4 py-5 text-sm text-muted">
                  No new requests. When someone adds you, it shows up here.
                </p>
              ) : (
                <Grid>
                  {received.map((request) => (
                    <PersonCard key={request._id} person={request.sender} note={ago(request.createdAt)}>
                      {incomingButtons(request)}
                    </PersonCard>
                  ))}
                </Grid>
              )}
            </section>

            <section>
              <SectionTitle count={sentRequests.length}>Sent</SectionTitle>
              {sentRequests.length === 0 ? (
                <p className="rounded-2xl bg-elevated px-4 py-5 text-sm text-muted">
                  You have no requests waiting for an answer.
                </p>
              ) : (
                <Grid>
                  {sentRequests.map((request) => (
                    <PersonCard
                      key={request._id}
                      person={request.receiver}
                      note={`Sent ${ago(request.createdAt)}`}
                      corner={<Clock size={16} className="mt-1 text-faint" />}
                    >
                      {cancelButton(request)}
                    </PersonCard>
                  ))}
                </Grid>
              )}
            </section>
          </div>
        )}

        {tab === "find" && (
          <>
            <Input
              autoFocus
              placeholder="Name, username, email or full mobile number"
              aria-label="Find people"
              startIcon={<Search size={17} />}
              endAdornment={search.loading ? <Spinner size={16} className="mr-2 text-accent" /> : null}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              wrapperClassName="mb-4"
            />
            {!keyword.trim() ? (
              <EmptyState icon={<Search size={24} />} title="Find someone">
                Type a name or email. A mobile number has to be typed in full, with country code.
              </EmptyState>
            ) : search.results.length > 0 ? (
              <Grid>{search.results.map(resultCard)}</Grid>
            ) : (
              !search.loading &&
              search.keyword === keyword.trim() && (
                <EmptyState icon={<Search size={24} />} title="Nobody found">
                  Check the spelling or try their email address.
                </EmptyState>
              )
            )}
          </>
        )}

        {tab === "blocked" &&
          (blockedProfiles.length === 0 ? (
            <EmptyState icon={<ShieldOff size={24} />} title="Nobody is blocked">
              People you block can't message you, call you or send requests.
            </EmptyState>
          ) : (
            <Grid>
              {blockedProfiles.map((person) => (
                <PersonCard key={person._id} person={person} note="Blocked">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 bg-surface"
                    loading={busy === person._id}
                    onClick={() => run(person._id, unblockUser(person._id))}
                  >
                    Unblock
                  </Button>
                </PersonCard>
              ))}
            </Grid>
          ))}
      </PageBody>

      <Menu open={Boolean(menu)} anchorEl={menu?.anchor} onClose={() => setMenu(null)} placement="bottom-end">
        <MenuItem icon={<UserMinus size={17} />} onClick={() => askRemove(menu.friend)}>
          Remove friend
        </MenuItem>
        <MenuItem icon={<Ban size={17} />} danger onClick={() => askBlock(menu.friend)}>
          Block
        </MenuItem>
      </Menu>

      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
    </PageCard>
  );
};

export default ContactsPage;
