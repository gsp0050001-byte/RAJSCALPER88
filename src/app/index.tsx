import { Photo } from "../components/Photo";
import { useNotificationReads } from "../hooks/notificationReads";
import * as Secure from "expo-secure-store";
import { GroupManagement } from "../features/groups";
import { Brand, Navigation } from "../components/trading";
import { Login } from "../features/access";
import { register, observeNotifications } from "../services/push";
import { useScreenBack } from "../hooks/navigation";
import { useState, useEffect, useRef } from "react";
import {
  ScrollView,
  View,
  Pressable,
  RefreshControl,
  AppState,
  Keyboard,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { configured, db, result } from "../services/db";
import {
  T,
  B,
  Row,
  Card,
  Section,
  usePalette,
  usePrefs,
} from "../components/ui";
import { Feed, Composer } from "../features/feed";
import { Plans, Payments, Settings } from "../features/plans";
import { Admin, Groups, Profile } from "../features/members";

function Appearance() {
  const { mode, set } = usePrefs();
  return (
    <Row>
      {["System", "Light", "Dark"].map((x) => (
        <B key={x} label={x} primary={mode === x} on={() => set(x)} />
      ))}
    </Row>
  );
}
const logout = async () => {
  try {
    await register(false);
  } finally {
    await result(db.auth.signOut({ scope: "local" }));
  }
};
export default function Root() {
  const c = usePalette(),
    cache = useQueryClient();
  const [uid, set] = useState<string | null>(),
    [active, focus] = useState(true);
  useEffect(() => {
    if (!configured) return;
    const { data } = db.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") cache.clear();
      if (s?.user.id && Secure.getItem("setup-complete") !== "yes")
        Secure.setItem("setup-complete", "yes");
      set(s?.user.id || null);
    });
    const listener = AppState.addEventListener("change", (s) => {
      focus(s === "active");
      if (s === "active") cache.invalidateQueries();
    });
    return () => {
      data.subscription.unsubscribe();
      listener.remove();
    };
  }, []);
  const q = useQuery({
    queryKey: ["role", uid],
    enabled: !!uid && active,
    refetchInterval: 15000,
    queryFn: async () => {
      const row = await result(
        db.from("roles").select("role").eq("user_id", uid!).single(),
      );
      if (!["ADMIN", "USER"].includes(row.role))
        throw Error("Account unavailable");
      return row.role as string;
    },
  });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      {!configured ? (
        <Card>
          <T bold>Server configuration required</T>
          <T>Contact the administrator for a configured build.</T>
        </Card>
      ) : uid === undefined ? (
        <T>Restoring session…</T>
      ) : !uid ? (
        <Login />
      ) : q.error ? (
        <Card>
          <T>Account unavailable. Check your connection or account status.</T>
          <B label="Retry" on={() => q.refetch()} />
          <B label="Sign out" on={logout} />
        </Card>
      ) : q.data ? (
        <View
          style={{ flex: 1, opacity: active ? 1 : 0 }}
          pointerEvents={active ? "auto" : "none"}
        >
          <Home key={uid + q.data} uid={uid} admin={q.data === "ADMIN"} />
        </View>
      ) : (
        <T>Checking membership…</T>
      )}
    </SafeAreaView>
  );
}
function Home({ uid, admin }: { uid: string; admin: boolean }) {
  const c = usePalette(),
    cache = useQueryClient();
  const tabs = admin
    ? ["Dashboard", "Broadcast", "Users", "Plans Setup", "Settings"]
    : ["Feed", "Groups", "Plans", "Signals", "Profile"];
  const root = tabs[0];
  const [history, setHistory] = useState([{ page: root, group: "" }]);
  const { page, group } = history[history.length - 1];
  const go = (next: string, id = "") =>
    setHistory((old) => {
      if (next === root && !id) return [{ page: root, group: "" }];
      const found = old.findIndex((r) => r.page === next && r.group === id);
      return found >= 0
        ? old.slice(0, found + 1)
        : [...old, { page: next, group: id }];
    });
  const back = useScreenBack(history.length === 1, page + group, () =>
    setHistory((old) => (old.length > 1 ? old.slice(0, -1) : old)),
  );
  const list = useRef<ScrollView>(null);
  const [height, resize] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) =>
      resize(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () => resize(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const refresh = () => cache.invalidateQueries();
  const [category, chooseCategory] = useState("All");
  const categoryFor = (x: any) =>
    x.message.includes("Target")
      ? "Targets"
      : x.message.includes("Signal") || x.message.includes("signal")
        ? "Signals"
        : x.post_id
          ? "Broadcasts"
          : "Billing";
  const reads = useNotificationReads(uid);
  const [target, showTarget] = useState<any>(null);
  useEffect(() => {
    const stop = observeNotifications(uid, (postId, id) => {
      if (id || postId) reads.mark({ id, postId });
      showTarget(null);
      if (!postId) {
        go("Notifications");
        return;
      }
      setHistory((old) => {
        const inboxIndex = old.findIndex((r) => r.page === "Notifications");
        const base = inboxIndex < 0 ? old : old.slice(0, inboxIndex);
        return [
          ...base,
          { page: "Notifications", group: "" },
          { page: "Notification details", group: postId },
        ];
      });
      refresh();
    });
    const channel = db
      .channel("updates")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: "user_id=eq." + uid,
        },
        (event) => {
          const row = event.new as any;
          if (event.eventType === "INSERT" && row.message?.includes("Target"))
            showTarget(row);
          if (event.eventType === "UPDATE") void reads.sync();
          else refresh();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "group_changes" },
        () => {
          for (const key of [
            "group_catalog",
            "plan_options",
            "dashboard",
            "search_members",
            "plans",
            "posts",
            "update",
            "subscriptions",
            "group_roster",
          ])
            void cache.invalidateQueries({ queryKey: [key] });
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void reads.sync();
      });
    return () => {
      stop();
      void db.removeChannel(channel);
    };
  }, []);
  const inbox = useQuery({
    queryKey: ["alerts", uid],
    queryFn: () =>
      result(
        db
          .from("notifications")
          .select("*")
          .eq("user_id", uid)
          .order("created_at", { ascending: false })
          .limit(60),
      ),
    refetchInterval: 30000,
  });
  const prefs = (
    <>
      <Card>
        <Section
          icon="contrast-outline"
          title="Appearance"
          description="Match your device or choose a theme for this app."
        />
        <Appearance />
      </Card>
    </>
  );
  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: c.card,
          borderBottomWidth: 1,
          borderColor: c.line,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            alignItems: "center",
            flex: 1,
          }}
        >
          {history.length > 1 && (
            <Pressable accessibilityLabel="Back" hitSlop={10} onPress={back}>
              <Ionicons name="arrow-back" size={23} color={c.text} />
            </Pressable>
          )}
          <Brand />
          {admin && !history.slice(1).length && <T color={c.gold}>Admin</T>}
        </View>
        <Pressable
          accessibilityLabel={
            "Notifications, " + (reads.unread ?? 0) + " unread"
          }
          style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
          onPress={() => go("Notifications")}
          hitSlop={12}
        >
          <Ionicons
            name="notifications-outline"
            size={25}
            color={reads.unread ? c.green : c.text}
          />
          {!!reads.unread && (
            <T bold color={c.green}>
              {reads.unread}
            </T>
          )}
        </Pressable>
      </View>
      {reads.failed && (
        <B label="Read status not saved · Retry" on={reads.retry} />
      )}
      <ScrollView
        style={{ flex: 1 }}
        ref={list}
        key={page === "Notification details" ? page + group : page}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 15,
          gap: 14,
          paddingBottom: 32 + height,
        }}
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={refresh} />
        }
      >
        <T size={22} bold>
          {page}
          {page === "Notifications" && reads.unread !== undefined
            ? ` · ${reads.unread} unread`
            : ""}
        </T>
        {page === "Notification details" && (
          <PostDetails key={group} postId={group} close={back} />
        )}
        {target && (
          <TargetNotice
            event={target}
            close={() => {
              reads.mark({ id: target.id });
              showTarget(null);
            }}
          />
        )}
        {page === "Notifications" && (
          <>
            <B
              label="Mark all as read"
              on={async () => {
                await result(
                  db
                    .from("notifications")
                    .update({ seen: true })
                    .eq("user_id", uid)
                    .eq("seen", false),
                );
                await refresh();
              }}
            />
            <Row>
              {["All", "Signals", "Targets", "Broadcasts", "Billing"].map(
                (k) => (
                  <B
                    key={k}
                    label={k}
                    primary={category === k}
                    on={() => chooseCategory(k)}
                  />
                ),
              )}
            </Row>
            {inbox.isLoading ? (
              <T>Loading notifications…</T>
            ) : inbox.error ? (
              <B label="Retry notifications" on={() => inbox.refetch()} />
            ) : !inbox.data?.some(
                (x: any) => category === "All" || categoryFor(x) === category,
              ) ? (
              <T color={c.muted}>No notifications here yet.</T>
            ) : null}
            {inbox.data
              ?.filter(
                (x: any) => category === "All" || categoryFor(x) === category,
              )
              .map((x: any) => (
                <Card key={x.id}>
                  <T color={x.seen ? c.muted : c.green}>{x.message}</T>
                  {!x.post_id && !x.seen && (
                    <B
                      label="Mark as read"
                      on={() => reads.mark({ id: x.id })}
                    />
                  )}
                  {x.post_id && (
                    <B
                      label="View update"
                      on={() => {
                        reads.mark({ id: x.id });
                        go("Notification details", x.post_id);
                      }}
                    />
                  )}
                  <T size={12}>{new Date(x.created_at).toLocaleString()}</T>
                </Card>
              ))}
          </>
        )}
        {["Feed", "Signals", "Broadcast"].includes(page) && (
          <>
            {admin && (
              <Row>
                <B
                  label="New broadcast"
                  primary
                  on={() => go("New broadcast")}
                />
                <B label="Share signal" on={() => go("Share signal")} />
              </Row>
            )}
            <Feed
              uid={uid}
              admin={admin}
              signal={page === "Signals"}
              group={group}
              filter={(id) => go(page, id)}
            />
          </>
        )}
        {admin && (page === "New broadcast" || page === "Share signal") && (
          <Composer
            uid={uid}
            initialSignal={page === "Share signal"}
            close={back}
            done={() =>
              setHistory([
                { page: root, group: "" },
                { page: "Broadcast", group: "" },
              ])
            }
          />
        )}
        {page === "Groups" && (
          <Groups
            plans={(id) => go("Plans", id)}
            open={(id) => {
              go("Feed", id);
            }}
          />
        )}
        {page === "Dashboard" && (
          <>
            <Admin dashboard />
            <B label="Manage groups" on={() => go("Group management")} />
            <B
              primary
              label="＋ New broadcast"
              on={() => go("New broadcast")}
            />
            <Payments admin uid={uid} />
          </>
        )}
        {admin && page === "Group management" && (
          <GroupManagement
            top={() => list.current?.scrollTo({ y: 0, animated: false })}
            uid={uid}
            plans={(id) => go("Plans Setup", id)}
          />
        )}
        {page === "Users" && <Admin />}
        {page.startsWith("Plans") && (
          <Plans
            key={page + group}
            initial={group}
            top={() => list.current?.scrollTo({ y: 0, animated: false })}
            uid={uid}
            admin={admin}
          />
        )}
        {page === "Profile" && (
          <>
            <Profile
              uid={uid}
              plans={(id) => go("Plans", id)}
              open={(id) => go("Feed", id)}
            />
            {prefs}
            <Payments uid={uid} />
            <B label="Sign out" on={logout} />
          </>
        )}
        {page === "Settings" && (
          <>
            {prefs}
            <Settings uid={uid} manage={() => go("Group management")} />
            <Card>
              <Section
                icon="person-circle-outline"
                title="Account"
                description="End your session on this device."
              />
              <B label="Sign out" on={logout} />
            </Card>
          </>
        )}
      </ScrollView>
      {!height && page !== "New broadcast" && page !== "Share signal" && (
        <Navigation admin={admin} page={page} on={(s) => go(s)} />
      )}
    </>
  );
}

function TargetNotice({ event, close }: { event: any; close: () => void }) {
  const c = usePalette();
  const Modal = require("react-native").Modal;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <ScrollView
        style={{ backgroundColor: c.overlay }}
        contentContainerStyle={{
          padding: 18,
          flexGrow: 1,
          justifyContent: "center",
        }}
      >
        <PostDetails
          postId={event.post_id}
          message={event.message}
          close={close}
        />
      </ScrollView>
    </Modal>
  );
}

function PostDetails({
  postId,
  message,
  close,
}: {
  postId: string;
  message?: string;
  close: () => void;
}) {
  const c = usePalette();
  const q = useQuery({
    queryKey: ["update", postId],
    queryFn: () =>
      result(
        db
          .from("posts")
          .select("title,body,signals(*),post_images(path)")
          .eq("id", postId)
          .eq("deleted", false)
          .single(),
      ),
  });
  const s = q.data?.signals;
  return (
    <Card>
      {message && (
        <T size={21} bold color={c.green}>
          {message}
        </T>
      )}
      {q.isLoading && <T>Loading post…</T>}
      {q.error ? (
        <>
          <T>
            Unable to open this post. Check your connection and group access.
          </T>
          <B label="Retry" on={() => q.refetch()} />
        </>
      ) : (
        q.data && (
          <>
            <View style={{ gap: 12 }}>
              <T bold size={22} color={c.green}>
                {q.data.title}
              </T>
              <T>{q.data.body}</T>
            </View>
            {s && (
              <>
                <T>
                  {s.symbol} · {s.status}
                </T>
                <T>
                  Entry {s.entry} · Stop {s.sl}
                </T>
                <T>
                  Target 1 {s.target1} · Target 2 {s.target2}
                </T>
              </>
            )}
            {q.data.post_images?.map((i: { path: string }) => (
              <Photo key={i.path} bucket="charts" path={i.path} />
            ))}
          </>
        )
      )}
      <B label="Close" primary on={close} />
    </Card>
  );
}
