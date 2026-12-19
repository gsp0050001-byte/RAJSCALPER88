import { useQuery } from "@tanstack/react-query";
import { useCatalog } from "./groups";
import { useLayer } from "../hooks/navigation";
import { Badge, Metrics } from "../components/trading";
import { View, Linking, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Section, usePalette, dialog } from "../components/ui";
import { register, registrationStatus } from "../services/push";
import { result } from "../services/db";
import { useEffect, useState } from "react";
import { B, T, Card, Row, Photo } from "../components/ui";
import { db, upload } from "../services/db";
import { useFields, useRows, cash } from "../hooks/data";
export function Groups({
  open,
  plans,
}: {
  plans: (id: string) => void;
  open: (id: string) => void;
}) {
  const { rows, state } = useCatalog();
  const { v: query, field: input } = useFields();
  const [members, show] = useState("");
  const roster = useQuery({
    queryKey: ["group_roster", members],
    enabled: !!members && rows.some((g) => g.id === members && g.member),
    queryFn: async () =>
      (await result(db.rpc("member_list", { g: members }))) as {
        name: string;
      }[],
    refetchInterval: 20000,
  });
  useEffect(() => {
    if (members && !rows.some((g) => g.id === members && g.member)) show("");
  }, [rows, members]);
  useLayer(!!members, () => show(""));
  const matching = rows.filter(
    (g) =>
      g.enabled &&
      (g.name + " " + g.description)
        .toLowerCase()
        .includes(query.groups?.trim().toLowerCase() || ""),
  );
  return (
    <>
      {state}
      {input("groups", "Search groups")}
      {!state && !matching.length && <T>No matching groups</T>}
      {matching.map((g) => (
        <Card key={g.id}>
          <Row>
            <T bold size={17}>
              {g.name}
            </T>
            <Badge
              label={g.member ? "Joined" : "Locked"}
              tone={g.member ? "green" : "gold"}
            />
          </Row>
          {!!g.description && <T>{g.description}</T>}
          {!!g.image_path && (
            <Photo bucket="group-images" path={g.image_path} />
          )}
          {!g.is_free && (
            <B
              label={g.member ? "Subscription & renewal" : "View plans"}
              primary={!g.member}
              on={() => plans(g.id)}
            />
          )}
          {g.member ? (
            <>
              <B
                label={members === g.id ? "Close members" : "Members"}
                on={() => show(members === g.id ? "" : g.id)}
              />
              {members === g.id &&
                (roster.error ? (
                  <B label="Retry member list" on={() => roster.refetch()} />
                ) : (
                  <T>
                    {roster.isLoading
                      ? "Loading…"
                      : roster.data?.map((m) => m.name).join(", ") ||
                        "No members yet"}
                  </T>
                ))}
              <B primary label="Enter group" on={() => open(g.id)} />
            </>
          ) : (
            <T>Requires an eligible membership</T>
          )}
        </Card>
      ))}
    </>
  );
}
export function Profile({
  uid,
  plans,
  open,
}: {
  uid: string;
  plans: (id?: string) => void;
  open: (id: string) => void;
}) {
  const c = usePalette(),
    profiles = useRows("profiles"),
    user = profiles.rows.find((p) => p.id === uid),
    terms = useRows(
      "subscriptions",
      "*,plan_options(title,group_id,groups(name))",
    ),
    groups = useCatalog(),
    [editing, edit] = useState(false),
    { field, v, set } = useFields();
  useLayer(editing, () => edit(false));
  const status = useQuery({
    queryKey: ["device-status", uid],
    queryFn: registrationStatus,
    refetchInterval: 20000,
  });
  const avatar = useQuery({
    queryKey: ["portrait", uid, user?.avatar],
    enabled: !!user?.avatar,
    queryFn: async () =>
      (
        await result(
          db.storage.from("avatars").createSignedUrl(user.avatar, 600),
        )
      ).signedUrl,
    refetchInterval: 480000,
  });
  if (!user) return profiles.state;
  const save = (values: any) =>
    profiles.run(db.from("profiles").update(values).eq("id", uid));
  const joined = groups.rows.filter((g) => g.member),
    subscriptions = terms.rows.filter((t) => t.user_id === uid && !t.ended);
  const now = Date.now();
  const active = subscriptions.filter(
    (t) =>
      Date.parse(t.starts) <= now &&
      (!t.expires || Date.parse(t.expires) > now),
  );
  const ready = status.data?.allowed && user.alerts && status.data?.registered;
  return (
    <>
      <Card>
        <Row>
          {user.avatar && avatar.data ? (
            <Image
              accessibilityLabel="Profile photo"
              source={{ uri: avatar.data }}
              style={{
                height: 74,
                width: 74,
                borderRadius: 37,
                borderColor: c.green,
                borderWidth: 2,
              }}
            />
          ) : (
            <View
              style={{
                height: 70,
                width: 70,
                borderRadius: 35,
                backgroundColor: c.green,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <T bold size={24} color={c.ink}>
                {user.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((x: string) => x[0])
                  .join("")
                  .toUpperCase()}
              </T>
            </View>
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <T bold size={23}>
              {user.name}
            </T>
            <T color={c.muted} size={14}>
              {user.email}
            </T>
            {!!user.phone && <T color={c.muted}>{user.phone}</T>}
          </View>
        </Row>
        <View style={{ flexDirection: "row", gap: 12 }}>
          {[
            [joined.length, "Active groups"],
            [active.length, "Active plans"],
          ].map(([n, label]) => (
            <View
              key={label}
              style={{
                flex: 1,
                borderRadius: 14,
                backgroundColor: c.bg,
                padding: 12,
              }}
            >
              <T size={22} bold color={c.green}>
                {n}
              </T>
              <T size={13} color={c.muted}>
                {label}
              </T>
            </View>
          ))}
        </View>
        {editing ? (
          <>
            {field("name", "Full name")}
            <B
              label="Change photo"
              on={async () => {
                const path = await upload("avatars", uid);
                if (path) await save({ avatar: path });
              }}
            />
            <B
              primary
              label="Save profile"
              on={async () => {
                const name = v.name?.trim();
                if (!name || name.length > 80)
                  throw Error("Enter a name up to 80 characters.");
                await save({ name });
                edit(false);
              }}
            />
            <B label="Cancel" on={() => edit(false)} />
          </>
        ) : (
          <B
            label="Edit profile"
            on={() => {
              set({ name: user.name });
              edit(true);
            }}
          />
        )}
      </Card>
      <Card>
        <Section
          icon="people-outline"
          title="My groups"
          description="Open a group to see its latest posts."
        />
        {groups.state ||
          (!joined.length && <T color={c.muted}>No active groups</T>)}
        {joined.map((g) => (
          <B key={g.id} label={g.name + "   ›"} on={() => open(g.id)} />
        ))}
      </Card>
      <Card>
        <Section
          icon="calendar-outline"
          title="Subscriptions"
          description="Your plans, access dates and renewals"
        />
        {terms.state}
        {subscriptions.map((t) => {
          const plan = t.plan_options,
            days = t.expires
              ? Math.ceil((Date.parse(t.expires) - now) / 86400000)
              : null,
            scheduled = Date.parse(t.starts) > now;
          return (
            <View
              key={t.id}
              style={{
                gap: 6,
                borderRadius: 14,
                padding: 13,
                backgroundColor: c.bg,
              }}
            >
              <Row>
                <Badge
                  label={
                    scheduled
                      ? "Scheduled"
                      : days === null
                        ? "Lifetime"
                        : days <= 0
                          ? "Expired"
                          : days + " days left"
                  }
                  tone={days !== null && days <= 0 ? "muted" : "green"}
                />
              </Row>
              <T bold>
                {plan?.groups?.name ?? "Membership"} · {plan?.title}
              </T>
              <T color={c.muted} size={13}>
                Starts {new Date(t.starts).toLocaleDateString()}
                {t.expires
                  ? "  ·  Expires " + new Date(t.expires).toLocaleDateString()
                  : ""}
              </T>
              {plan?.group_id && (
                <B
                  label="View renewal options"
                  on={() => plans(plan.group_id)}
                />
              )}
            </View>
          );
        })}
        <B primary label="Explore plans" on={() => plans()} />
      </Card>
      <Card>
        <Section
          icon="notifications-outline"
          title="Notifications"
          description="Firebase alerts for this Android phone"
        />
        {status.isLoading ? (
          <T>Checking device…</T>
        ) : status.error ? (
          <B label="Retry device check" on={() => status.refetch()} />
        ) : (
          <>
            {[
              ["Android permission", status.data?.allowed],
              ["Phone registered", status.data?.registered],
              ["Account alerts", user.alerts],
            ].map(([label, yes]) => (
              <Row key={String(label)}>
                <Ionicons
                  name={yes ? "checkmark-circle" : "ellipse-outline"}
                  size={19}
                  color={yes ? c.green : c.muted}
                />
                <T>
                  {String(label)} · {yes ? "Yes" : "No"}
                </T>
              </Row>
            ))}
            {!status.data?.allowed && (
              <B
                label="Open Android settings"
                on={() => Linking.openSettings()}
              />
            )}
          </>
        )}
        <B
          primary={!ready}
          label={
            ready
              ? "Refresh device registration"
              : "Register this phone for alerts"
          }
          on={async () => {
            await register(true);
            await save({ alerts: true });
            await status.refetch();
          }}
        />
        {user.alerts && (
          <B
            label="Pause account alerts"
            on={async () => {
              await save({ alerts: false });
              await register(false);
              await status.refetch();
            }}
          />
        )}
      </Card>
      <Card>
        <Section
          icon="shield-checkmark-outline"
          title="Account & support"
          description="Security and help with your membership"
        />
        <B
          label="Password help"
          on={() =>
            dialog(
              "Change your password",
              "Sign out, enter your email and choose Forgot password. Open the reset link on this phone.",
            )
          }
        />
        <B
          label="Membership support"
          on={() =>
            dialog(
              "Membership help",
              "For pending access, check payment history below. Your group opens after approval. For missing alerts, check Android permission and refresh device registration above.",
            )
          }
        />
      </Card>
    </>
  );
}
export function Admin({ dashboard = false }: { dashboard?: boolean }) {
  const { v, field } = useFields(),
    [selected, pick] = useState("");
  const [group, filter] = useState(""),
    [status, choose] = useState("All");
  useLayer(!!selected, () => pick(""));
  const [tierFilter, setTier] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSearch(v.search?.trim() || ""), 300);
    return () => clearTimeout(t);
  }, [v.search]);
  const { rows, state, run, more } = useRows("search_members", "*", {
      search_text: search,
      group_filter: group || null,
      account_filter: status,
      plan_filter: tierFilter || null,
    }),
    groupList = useCatalog(),
    tiers = useRows("plans"),
    payments = useRows("payment_requests");
  const summary = useRows("dashboard");
  const metrics: Record<string, number> = summary.rows[0]?.metrics || {};
  if (dashboard)
    return (
      summary.state || (
        <Metrics
          items={Object.entries(metrics).map(([k, n]) => [
            k,
            ["Month", "Today"].includes(k) ? cash(n) : String(n),
          ])}
        />
      )
    );
  return (
    <>
      <Card>
        <T>Members appear here after email registration.</T>
      </Card>
      <Row>
        {["All", "Active", "Expired", "Disabled"].map((x) => (
          <B label={x} key={x} primary={status === x} on={() => choose(x)} />
        ))}
      </Row>
      <Row>
        {groupList.rows.map((g) => (
          <B
            key={g.id}
            primary={g.id === group}
            label={g.name + (g.enabled ? "" : " · Inactive")}
            on={() => filter(group === g.id ? "" : g.id)}
          />
        ))}
      </Row>
      <T bold>Plan</T>
      <Row>
        <B label="All plans" primary={!tierFilter} on={() => setTier("")} />
        {tiers.rows
          .filter((t) => t.group_id)
          .map((t) => (
            <B
              key={t.id}
              label={
                (groupList.rows.find((g) => g.id === t.group_id)?.name || "") +
                " · " +
                t.name
              }
              primary={tierFilter === t.id}
              on={() => setTier(t.id)}
            />
          ))}
      </Row>
      {field("search", "Search name, email or plan")}
      {state}
      {rows.map((p) => {
        const term = p,
          tier = p.tier;
        return (
          <Card key={p.id}>
            <T bold>
              {p.name} · {tier}
            </T>
            <T>
              {p.phone} {p.email}
            </T>
            <T>
              {p.enabled ? "Enabled" : "Disabled"}{" "}
              {term?.expires && new Date(term.expires).toLocaleDateString()}
            </T>
            <B label="Manage" on={() => pick(selected === p.id ? "" : p.id)} />
            {selected === p.id && (
              <>
                {field(p.id, "Updated name")}
                <B
                  label="Save name"
                  on={() =>
                    run(
                      db.rpc("edit_member", {
                        member: p.id,
                        display_name: v[p.id],
                      }),
                    )
                  }
                />
                <T>Group access within plan</T>
                {groupList.rows.map((g) => (
                  <B
                    key={g.id}
                    label={
                      (p.group_ids.includes(g.id)
                        ? "Remove · "
                        : "Restore if eligible · ") + g.name
                    }
                    on={() =>
                      run(
                        db.from("group_members").upsert(
                          {
                            user_id: p.id,
                            group_id: g.id,
                            allowed: !p.group_ids.includes(g.id),
                          },
                          { onConflict: "user_id,group_id" },
                        ),
                      )
                    }
                  />
                ))}
                <B
                  label={p.enabled ? "Disable account" : "Enable account"}
                  on={() =>
                    run(
                      db.rpc("enable_account", {
                        member: p.id,
                        state: !p.enabled,
                      }),
                    )
                  }
                />
                {payments.rows
                  .filter((r) => r.user_id === p.id)
                  .map((r) => (
                    <T key={r.id}>
                      {r.status} · {cash(r.amount)} · {r.ref}
                    </T>
                  ))}
              </>
            )}
          </Card>
        );
      })}
      {more}
    </>
  );
}
