import { Preview } from "../features/preview";
import { register } from "../services/push";
import { useState, useEffect } from "react";
import {
  ScrollView,
  View,
  Pressable,
  RefreshControl,
  AppState,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { configured, db, result } from "../services/db";
import { T, B, Row, Card, Field, usePalette, usePrefs } from "../components/ui";
import { Feed, Composer } from "../features/feed";
import { Plans, Payments, Settings } from "../features/plans";
import { Admin, Groups, Profile } from "../features/members";

function Login() {
  const [phone, set] = useState(""),
    [otp, code] = useState(""),
    [sent, send] = useState(false),
    [reg, register] = useState(false);
  const c = usePalette();
  const mobile = phone.startsWith("+") ? phone : "+91" + phone;
  return (
    <ScrollView
      contentContainerStyle={{
        padding: 24,
        gap: 20,
        paddingTop: configured ? 100 : 20,
      }}
    >
      <T bold color={c.green} size={32}>
        ϟ rajscalper88
      </T>
      <T bold size={24}>
        Welcome to rajscalper88
      </T>
      <T color={c.muted}>Trading setups and community alerts</T>
      {!configured ? (
        <>
          <Appearance />
          <Preview />
          <T>Connect Supabase to enable sign-in.</T>
        </>
      ) : (
        <Card>
          <Row>
            {["Login", "Register"].map((s, i) => (
              <B
                key={s}
                label={s}
                primary={reg === !!i}
                on={() => {
                  register(!!i);
                  send(false);
                }}
              />
            ))}
          </Row>
          {sent ? (
            <>
              <T>Enter the code sent to {mobile}</T>
              <Field label="Verification code" value={otp} on={code} number />
              <B
                primary
                label="Verify and continue"
                on={() =>
                  result(
                    db.auth.verifyOtp({
                      phone: mobile,
                      token: otp,
                      type: "sms",
                    }),
                  )
                }
              />
              <B label="Change number or resend" on={() => send(false)} />
            </>
          ) : (
            <>
              <Field
                label="Mobile number (+91 by default)"
                value={phone}
                on={set}
              />
              <B
                primary
                label="Send verification code"
                on={async () => {
                  await result(
                    db.auth.signInWithOtp({
                      phone: mobile,
                      options: { shouldCreateUser: reg },
                    }),
                  );
                  send(true);
                }}
              />
            </>
          )}
        </Card>
      )}
      {configured && <Appearance />}
    </ScrollView>
  );
}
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
    const { data } = db.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") cache.clear();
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
      return row.role as string;
    },
  });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      {!active ? null : uid === undefined && configured ? (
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
        <Home key={uid + q.data} uid={uid} admin={q.data === "ADMIN"} />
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
  const icons = admin
    ? ["stats-chart", "megaphone", "people", "card", "settings"]
    : ["newspaper", "people", "clipboard", "pulse", "person"];
  const [page, go] = useState(tabs[0]),
    [group, filter] = useState("");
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
  const [target, showTarget] = useState<any>(null);
  useEffect(() => {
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
          refresh();
        },
      )
      .subscribe();
    return () => {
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
          .order("created_at", { ascending: false })
          .limit(60),
      ),
    refetchInterval: 30000,
  });
  const prefs = (
    <>
      <Appearance />
      <B label="Sign out" on={logout} />
    </>
  );
  return (
    <>
      <View className="flex-row items-center justify-between px-4 py-3">
        <Row>
          <Ionicons name="pulse" color={c.green} size={26} />
          <T bold size={20}>
            rajscalper88
          </T>
          {admin && <T color={c.gold}>Admin</T>}
        </Row>
        <Pressable
          accessibilityLabel="Notifications"
          onPress={() => go("Notifications")}
          hitSlop={12}
        >
          <Ionicons
            name="notifications-outline"
            size={25}
            color={inbox.data?.some((x: any) => !x.seen) ? c.green : c.text}
          />
        </Pressable>
      </View>
      <ScrollView
        key={page + group}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 15, gap: 14, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={refresh} />
        }
      >
        <T size={22} bold>
          {page}
        </T>
        {target && (
          <TargetNotice event={target} close={() => showTarget(null)} />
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
                    .eq("user_id", uid),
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
            {inbox.data
              ?.filter(
                (x: any) => category === "All" || categoryFor(x) === category,
              )
              .map((x: any) => (
                <Card key={x.id}>
                  <T color={x.seen ? c.muted : c.green}>{x.message}</T>
                  {x.post_id && (
                    <B label="View update" on={() => showTarget(x)} />
                  )}
                  <T size={12}>{new Date(x.created_at).toLocaleString()}</T>
                </Card>
              ))}
          </>
        )}
        {["Feed", "Signals", "Broadcast"].includes(page) && (
          <>
            {admin && <Composer uid={uid} />}
            <Feed
              uid={uid}
              admin={admin}
              signal={page === "Signals"}
              group={group}
              filter={filter}
            />
          </>
        )}
        {page === "Groups" && (
          <Groups
            open={(id) => {
              filter(id);
              go("Feed");
            }}
          />
        )}
        {page === "Dashboard" && (
          <>
            <Admin dashboard />
            <B
              primary
              label="＋ New broadcast or signal"
              on={() => go("Broadcast")}
            />
            <Payments admin uid={uid} />
          </>
        )}
        {page === "Users" && <Admin />}
        {page.startsWith("Plans") && <Plans uid={uid} admin={admin} />}
        {page === "Profile" && (
          <>
            <Profile uid={uid} />
            {prefs}
            <Payments uid={uid} />
          </>
        )}
        {page === "Settings" && (
          <>
            {prefs}
            <Settings uid={uid} />
          </>
        )}
      </ScrollView>
      <View
        style={{
          flexDirection: "row",
          borderTopWidth: 1,
          borderColor: c.line,
          backgroundColor: c.card,
        }}
      >
        {tabs.map((s, i) => (
          <Pressable
            key={s}
            style={{
              flex: 1,
              alignItems: "center",
              paddingVertical: 11,
              borderTopWidth: 2,
              borderColor: s === page ? c.green : "transparent",
            }}
            onPress={() => {
              filter("");
              go(s);
            }}
          >
            <Ionicons
              name={icons[i] as any}
              color={s === page ? c.green : c.muted}
              size={21}
            />
            <T size={11} color={s === page ? c.green : c.muted}>
              {s}
            </T>
          </Pressable>
        ))}
      </View>
    </>
  );
}

function TargetNotice({ event, close }: { event: any; close: () => void }) {
  const c = usePalette();
  const q = useQuery({
    queryKey: ["update", event.id],
    queryFn: () =>
      result(
        db
          .from("posts")
          .select("title,body,signals(*),post_images(path)")
          .eq("id", event.post_id)
          .eq("deleted", false)
          .single(),
      ),
  });
  const s = q.data?.signals;
  const Modal = require("react-native").Modal;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <ScrollView
        style={{ backgroundColor: "#000b" }}
        contentContainerStyle={{
          padding: 18,
          flexGrow: 1,
          justifyContent: "center",
        }}
      >
        <Card>
          <T size={21} bold color={c.green}>
            {event.message}
          </T>
          {q.error ? (
            <T>This post is no longer available.</T>
          ) : (
            q.data && (
              <>
                <T bold>{q.data.title}</T>
                <T>{q.data.body}</T>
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
                {q.data.post_images?.[0] && (
                  <Photo bucket="charts" path={q.data.post_images[0].path} />
                )}
              </>
            )
          )}
          <B label="Close" primary on={close} />
        </Card>
      </ScrollView>
    </Modal>
  );
}
import { Photo } from "../components/ui";
