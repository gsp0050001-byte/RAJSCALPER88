import { useState, useEffect } from "react";
import {
  ScrollView,
  View,
  Text,
  Pressable,
  Alert,
  BackHandler,
  Switch,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Brand,
  Chips,
  Candle,
  Navigation,
  Metrics,
  Levels,
} from "../components/trading";
import { T, B, Field, Row, Card, usePalette, usePrefs } from "../components/ui";

const groups = [
  "VIP Scalpers",
  "BankNifty Intraday",
  "Gold Swing",
  "Free Community",
];
const symbols = ["NIFTY 50", "BANKNIFTY", "GOLD", "NIFTY 50"];
const plans = [
  [
    "VIP Scalper",
    "₹2,499",
    "Monthly",
    "Scalping setups",
    "Entry and exit alerts",
  ],
  [
    "Gold Scalper",
    "₹5,999",
    "Quarterly",
    "Gold swing setups",
    "Intraday analysis",
  ],
  [
    "VIP Lifetime",
    "₹14,999",
    "One time",
    "All premium groups",
    "Lifetime access",
  ],
];
type Setup = {
  id: number;
  group: string;
  title: string;
  note: string;
  prices: string[];
  status: string;
  pin: boolean;
};
const initialPosts: Setup[] = groups.map((group, i) => ({
  id: i,
  group,
  title:
    symbols[i] +
    [" · 5m Scalping", " · Intraday", " · Swing setup", " · Breakout watch"][i],
  note: [
    "Follow the marked entry zone and both targets on the chart.",
    "First target reached. The stop level has been updated.",
    "Watch the range marked on the sample chart.",
    "An example of a setup shared with the free community.",
  ][i],
  prices: [
    ["24,080 – 24,100", "23,980", "24,150", "24,220"],
    ["52,050", "51,850", "52,125", "52,250"],
    ["3,320", "3,300", "3,340", "3,360"],
    ["24,120", "24,040", "24,180", "24,240"],
  ][i],
  status: i === 1 ? "Target 1 Hit" : "Active",
  pin: false,
}));
const people = [
  ["Rohan M.", "VIP", "Active"],
  ["Amit P.", "Gold", "Active"],
  ["Sneha S.", "Silver", "Expired"],
  ["Pratik J.", "VIP Lifetime", "Active"],
];
const between = {
  flexDirection: "row" as const,
  justifyContent: "space-between" as const,
  alignItems: "center" as const,
  gap: 6,
};
function Reactions() {
  const c = usePalette(),
    [liked, set] = useState<number[]>([]);
  return (
    <Row>
      {["🔥", "🚀", "👍", "🎯"].map((x, i) => (
        <Pressable
          key={x}
          accessibilityLabel={"React " + x}
          onPress={() =>
            set(
              liked.includes(i) ? liked.filter((n) => n !== i) : [...liked, i],
            )
          }
          style={{
            paddingVertical: 8,
            paddingHorizontal: 9,
            borderRadius: 17,
            backgroundColor: liked.includes(i) ? c.green + "22" : c.bg,
            borderWidth: 1,
            borderColor: liked.includes(i) ? c.green : c.line,
          }}
        >
          <T size={12} color={liked.includes(i) ? c.green : c.text}>
            {x} {[148, 92, 56, 34][i] + Number(liked.includes(i))}
          </T>
        </Pressable>
      ))}
    </Row>
  );
}
export function Preview({
  initial,
  name,
  styleName,
  exit,
}: {
  initial: string;
  name: string;
  styleName: string;
  exit: () => void;
}) {
  const c = usePalette(),
    theme = usePrefs();
  const [admin, role] = useState(false),
    [page, go] = useState("Feed"),
    [group, filter] = useState(initial),
    [q, search] = useState(""),
    [status, choose] = useState("All"),
    [tier, plan] = useState(0),
    [pending, pay] = useState(""),
    [members, setMembers] = useState(people),
    [alerts, notify] = useState(true),
    [posts, save] = useState(initialPosts),
    [draft, edit] = useState<Setup | null>(null),
    [pricing, prices] = useState(plans),
    [showSearch, show] = useState(false);
  const root = admin ? "Dashboard" : "Feed";
  function open(s: string) {
    search("");
    choose("All");
    show(false);
    go(s);
  }
  function swap() {
    role(!admin);
    open(admin ? "Feed" : "Dashboard");
    filter("All");
  }
  function back() {
    if (page === "Compose") open("Broadcast");
    else if (page !== root) open(root);
    else if (admin) swap();
    else exit();
  }
  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => h.remove();
  });
  const head = (s: string) => (
    <Text
      style={{
        fontSize: 21,
        fontWeight: "800",
        letterSpacing: -0.6,
        color: c.text,
      }}
    >
      {s}
    </Text>
  );
  const icon = (
    key: keyof typeof Ionicons.glyphMap,
    on: () => void,
    label: string,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={7}
      onPress={on}
    >
      <Ionicons name={key} color={c.text} size={21} />
    </Pressable>
  );
  function compose(p?: Setup) {
    edit(
      p || {
        ...initialPosts[0],
        id: Date.now(),
        title: "",
        note: "",
        prices: ["", "", "", ""],
      },
    );
    open("Compose");
  }
  function update(p: Setup) {
    save((old) => [p, ...old.filter((x) => x.id !== p.id)]);
    filter(p.group);
    open("Broadcast");
  }
  const filtered = posts
    .filter(
      (p) =>
        (page === "Signals" || group === "All" || p.group === group) &&
        (status === "All" || p.status === status) &&
        (p.title + p.note).toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) => Number(b.pin) - Number(a.pin));
  const memberCards = members.map(([n, level, state], i) => {
    if (
      !(n + level).toLowerCase().includes(q.toLowerCase()) ||
      (status !== "All" && state !== status)
    )
      return null;
    return (
      <Card key={n}>
        <View style={between}>
          <View
            style={{
              width: 40,
              height: 40,
              backgroundColor: c.green + "17",
              borderRadius: 20,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <T bold color={c.green}>
              {n[0]}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T bold>{n}</T>
            <T size={12} color={c.muted}>
              {level} member
            </T>
          </View>
          <Badge label={state} tone={state === "Active" ? "green" : "red"} />
        </View>
        <Row>
          <B
            label={state === "Active" ? "Deactivate" : "Activate"}
            on={() =>
              setMembers(
                members.map((x, j) =>
                  i === j
                    ? [n, level, state === "Active" ? "Disabled" : "Active"]
                    : x,
                ),
              )
            }
          />
          <B
            label={level === "VIP" ? "Switch to Gold" : "Switch to VIP"}
            on={() =>
              setMembers(
                members.map((x, j) =>
                  i === j ? [n, level === "VIP" ? "Gold" : "VIP", state] : x,
                ),
              )
            }
          />
        </Row>
      </Card>
    );
  });
  const query = <Field label="Search" value={q} on={search} />;
  const prefs = (
    <>
      <Card>
        <T bold size={17}>
          Appearance
        </T>
        <Chips
          value={theme.mode}
          items={["System", "Light", "Dark"]}
          on={theme.set}
        />
        <View style={between}>
          <T>Sample alerts</T>
          <Switch
            value={alerts}
            onValueChange={notify}
            trackColor={{ true: c.green }}
          />
        </View>
      </Card>
      <B label="Exit demo" on={exit} />
    </>
  );
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          backgroundColor: c.card,
          borderBottomWidth: 1,
          borderColor: c.line,
          paddingHorizontal: 15,
          paddingVertical: 11,
          gap: 10,
        }}
      >
        <View style={between}>
          <Brand />
          <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
            {["Feed", "Signals", "Broadcast"].includes(page) &&
              icon(
                "search-outline",
                () => {
                  show(!showSearch);
                  search("");
                },
                "Search",
              )}
            {icon("notifications-outline", () => open("Alerts"), "Alerts")}
            {icon(
              c.dark ? "sunny-outline" : "moon-outline",
              () => theme.set(c.dark ? "Light" : "Dark"),
              "Change theme",
            )}
          </View>
        </View>
        <View style={between}>
          <T size={12} color={c.muted}>
            Demo · Sample data
          </T>
          <Pressable
            accessibilityRole="button"
            onPress={swap}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              backgroundColor: c.green + "12",
              borderRadius: 16,
              paddingVertical: 6,
              paddingHorizontal: 11,
            }}
          >
            <Ionicons name="swap-horizontal" size={15} color={c.green} />
            <T size={12} bold color={c.green}>
              {admin ? "Member view" : "Admin view"}
            </T>
          </Pressable>
        </View>
      </View>
      <ScrollView
        key={page}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          alignSelf: "center",
          width: "100%",
          maxWidth: 650,
          padding: 14,
          gap: 13,
          paddingBottom: 30,
        }}
      >
        {page !== "Feed" && (
          <View style={between}>
            {head(
              page === "Compose"
                ? "Share chart setup"
                : page === "Plans"
                  ? "Choose your plan"
                  : page === "Dashboard"
                    ? "Admin dashboard"
                    : page,
            )}
            {["Alerts", "Compose"].includes(page) &&
              icon("close", back, "Close")}
          </View>
        )}
        {showSearch && query}
        {page === "Dashboard" && (
          <>
            <Metrics
              items={[
                ["Total members", "1,482"],
                ["Active plans", "920 VIP"],
                ["Expiring soon", "18 users"],
                ["Today’s revenue", "₹28,450"],
              ]}
            />
            <Row>
              <B primary label="＋ New signal" on={() => compose()} />
              <B label="Manage plans" on={() => open("Plans Setup")} />
            </Row>
            <Card>
              <View style={between}>
                <T bold>Active signals</T>
                <Badge
                  label={
                    posts.filter((p) => p.status === "Active").length +
                    " active"
                  }
                />
              </View>
              {posts
                .filter((p) => p.status === "Active")
                .slice(0, 2)
                .map((p) => (
                  <Pressable
                    style={between}
                    key={p.id}
                    onPress={() => compose(p)}
                  >
                    <View style={{ flex: 1, paddingVertical: 7 }}>
                      <T bold size={14}>
                        {p.title}
                      </T>
                      <T color={c.muted} size={12}>
                        Target {p.prices[2]} · Stop {p.prices[1]}
                      </T>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      color={c.green}
                      size={18}
                    />
                  </Pressable>
                ))}
            </Card>
            <View style={between}>
              <T bold size={17}>
                Manage members
              </T>
              <Pressable onPress={() => open("Users")}>
                <T bold color={c.green}>
                  View all
                </T>
              </Pressable>
            </View>
            {memberCards.slice(0, 2)}
          </>
        )}
        {page === "Users" && (
          <>
            {query}
            <Chips
              items={["All", "Active", "Expired", "Disabled"]}
              value={status}
              on={choose}
            />
            {memberCards}
            {!memberCards.some(Boolean) && <T>No matching members</T>}
          </>
        )}
        {page === "Broadcast" && (
          <B primary label="＋ Share chart setup" on={() => compose()} />
        )}
        {["Feed", "Signals", "Broadcast"].includes(page) && (
          <>
            {page === "Signals" ? (
              <Chips
                items={["All", "Active", "Target 1 Hit", "Closed"]}
                value={status}
                on={choose}
              />
            ) : (
              <Chips items={["All", ...groups]} value={group} on={filter} />
            )}
            {!filtered.length && <T color={c.muted}>No matching setups</T>}
            {filtered.map((p) => (
              <Card key={p.id}>
                {page !== "Signals" && (
                  <View style={between}>
                    <View
                      style={{
                        borderRadius: 19,
                        backgroundColor: c.green + "16",
                        padding: 8,
                      }}
                    >
                      <Ionicons name="pulse" color={c.green} size={22} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Row>
                        <T bold size={14}>
                          rajscalper88
                        </T>
                        <Ionicons
                          name="checkmark-circle"
                          color={c.gold}
                          size={16}
                        />
                      </Row>
                      <T size={11} color={c.muted}>
                        {p.group} · {p.id > 3 ? "Just now" : "10:15 AM"}
                      </T>
                    </View>
                    {p.pin && <Badge label="Pinned" tone="gold" />}
                  </View>
                )}
                <View style={between}>
                  <View style={{ flex: 1 }}>
                    <T bold size={17}>
                      {p.title}
                    </T>
                  </View>
                  <Badge label={p.status} />
                </View>
                {page === "Signals" ? (
                  <View style={between}>
                    <View style={{ flex: 1 }}>
                      {p.prices.map((x, i) => (
                        <T size={13} key={i} color={i === 1 ? c.red : c.text}>
                          {["Entry", "Stop", "Target 1", "Target 2"][i]} {x}
                        </T>
                      ))}
                    </View>
                    <View style={{ width: "40%" }}>
                      <Candle small />
                    </View>
                  </View>
                ) : (
                  <>
                    <Candle />
                    <Levels values={p.prices} />
                  </>
                )}
                {!!p.note && (
                  <T color={c.muted} size={14}>
                    {p.note}
                  </T>
                )}
                <Reactions />
                {admin && (
                  <Row>
                    <B label="Edit" on={() => compose(p)} />
                    <B
                      label={p.pin ? "Unpin" : "Pin"}
                      on={() => update({ ...p, pin: !p.pin })}
                    />
                    <B
                      label="Delete"
                      on={() =>
                        Alert.alert("Delete demo post?", p.title, [
                          { text: "Cancel" },
                          {
                            text: "Delete",
                            onPress: () =>
                              save(posts.filter((x) => x.id !== p.id)),
                          },
                        ])
                      }
                    />
                  </Row>
                )}
              </Card>
            ))}
          </>
        )}
        {page === "Compose" && draft && (
          <Card>
            <Candle />
            <T size={12} color={c.muted}>
              Illustrative chart · Changes stay in this demo
            </T>
            <T bold>Setup title</T>
            <Field
              label="Market and timeframe"
              value={draft.title}
              on={(title) => edit({ ...draft, title })}
            />
            <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
              {draft.prices.map((v, i) => (
                <View key={i} style={{ flexBasis: "46%", flexGrow: 1, gap: 5 }}>
                  <T size={13} color={i === 1 ? c.red : c.muted}>
                    {["Entry zone", "Stop loss", "Target 1", "Target 2"][i]}
                  </T>
                  <Field
                    label="Price"
                    value={v}
                    on={(x) =>
                      edit({
                        ...draft,
                        prices: draft.prices.map((old, j) =>
                          j === i ? x : old,
                        ),
                      })
                    }
                  />
                </View>
              ))}
            </View>
            <Field
              label="Admin note"
              value={draft.note}
              on={(note) => edit({ ...draft, note })}
            />
            <T bold>Audience</T>
            <Chips
              items={groups}
              value={draft.group}
              on={(group) => edit({ ...draft, group })}
            />
            <T bold>Status</T>
            <Chips
              items={[
                "Active",
                "Target 1 Hit",
                "Target 2 Hit",
                "Stop Loss Hit",
                "Closed",
                "Cancelled",
              ]}
              value={draft.status}
              on={(status) => edit({ ...draft, status })}
            />
            <B
              label="Publish to demo feed"
              primary
              on={() => {
                if (!draft.title.trim() || draft.prices.some((p) => !p.trim()))
                  throw Error("Add a title and all four levels.");
                update(draft);
              }}
            />
          </Card>
        )}
        {page === "Groups" && (
          <>
            {query}
            {groups.map(
              (g, i) =>
                g.toLowerCase().includes(q.toLowerCase()) && (
                  <Card key={g}>
                    <View style={between}>
                      <Ionicons
                        name={i === 2 ? "diamond-outline" : "people-outline"}
                        size={24}
                        color={c.green}
                      />
                      <View style={{ flex: 1 }}>
                        <T bold>{g}</T>
                        <T color={c.muted} size={12}>
                          {["1,482", "820", "450", "2,100"][i]} members
                        </T>
                      </View>
                      <Badge
                        label={i === 3 ? "Free" : "Premium"}
                        tone={i === 3 ? "muted" : "gold"}
                      />
                    </View>
                    <T size={13} color={c.muted}>
                      {posts.find((p) => p.group === g)?.title || "No posts"}
                    </T>
                    <B
                      primary
                      label="Enter group"
                      on={() => {
                        filter(g);
                        open("Feed");
                      }}
                    />
                  </Card>
                ),
            )}
          </>
        )}
        {["Plans", "Plans Setup"].includes(page) && (
          <>
            {pricing.map(([label, price, time, a, b], i) => (
              <Pressable
                key={i}
                onPress={() => plan(i)}
                style={{
                  padding: 16,
                  borderWidth: tier === i ? 2 : 1,
                  borderRadius: 16,
                  gap: 9,
                  borderColor: tier === i ? c.green : i === 1 ? c.gold : c.line,
                  backgroundColor:
                    i === 1
                      ? c.gold + "0b"
                      : tier === i
                        ? c.green + "0b"
                        : c.card,
                }}
              >
                <View style={between}>
                  <T bold color={i === 1 ? c.gold : c.green}>
                    {label}
                  </T>
                  {tier === i && <Badge label="Selected" />}
                </View>
                <Row>
                  <T size={23} bold>
                    {price}
                  </T>
                  <T color={c.muted}>{time}</T>
                </Row>
                {[a, b].map((t) => (
                  <Row key={t}>
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={c.green}
                    />
                    <T size={14}>{t}</T>
                  </Row>
                ))}
                {admin && (
                  <Field
                    label="Sample price"
                    value={price}
                    on={(x) =>
                      prices(
                        pricing.map((a, j) =>
                          j === i ? [label, x, time, a[3], a[4]] : a,
                        ),
                      )
                    }
                  />
                )}
              </Pressable>
            ))}
            {!admin && (
              <Card>
                <T bold>Manual payment · UPI</T>
                <T size={13} color={c.muted}>
                  Preview only. No payment will be collected.
                </T>
                <B
                  primary
                  label={"Preview request · " + pricing[tier][1]}
                  on={() => pay(pricing[tier][0])}
                />
                {!!pending && (
                  <T color={c.green}>Demo request pending · {pending}</T>
                )}
              </Card>
            )}
          </>
        )}
        {page === "Profile" && (
          <>
            <Card>
              <Row>
                <Ionicons name="person-circle" size={48} color={c.green} />
                <T bold size={18}>
                  {name || "Demo member"}
                </T>
              </Row>
              <T>
                {styleName} · {initial}
              </T>
              <Badge label="VIP · Sample membership" tone="gold" />
              <B label="Manage plan" on={() => open("Plans")} />
              {!!pending && <T>Pending · {pending}</T>}
            </Card>
            {prefs}
          </>
        )}
        {page === "Settings" && (
          <>
            <Card>
              <T bold>Broadcasts only</T>
              <T color={c.muted}>
                The demo is isolated from live accounts. Leaving resets your
                sample changes.
              </T>
            </Card>
            {prefs}
          </>
        )}
        {page === "Alerts" &&
          (alerts ? (
            posts.slice(0, 3).map((p) => (
              <Card key={p.id}>
                <Badge label={p.status} />
                <T bold>{p.title}</T>
                <B
                  label="View setup"
                  on={() => {
                    filter(p.group);
                    open(admin ? "Broadcast" : "Feed");
                  }}
                />
              </Card>
            ))
          ) : (
            <T>Sample alerts are off.</T>
          ))}
      </ScrollView>
      <Navigation
        admin={admin}
        page={page}
        on={(s) => {
          if (s === "Feed") filter("All");
          open(s);
        }}
      />
    </View>
  );
}
