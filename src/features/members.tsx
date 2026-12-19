import { useQuery } from "@tanstack/react-query";
import { Price, useCatalog } from "./groups";
import { useLayer } from "../hooks/navigation";
import { Badge, Metrics } from "../components/trading";
import { register } from "../services/push";
import { result } from "../services/db";
import { useEffect, useState } from "react";
import { B, T, Card, Row, Photo } from "../components/ui";
import { db, upload } from "../services/db";
import { useFields, useRows, cash, confirmAction } from "../hooks/data";
export function Groups({ open }: { open: (id: string) => void }) {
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
          <Price group={g} />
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
export function Profile({ uid }: { uid: string }) {
  const { rows, state, run } = useRows("profiles"),
    user = rows[0],
    { v, field } = useFields(),
    terms = useRows("subscriptions", "*,plan_options(plans(name))"),
    groups = useCatalog();
  if (!user) return state;
  const save = (values: any) =>
    run(db.from("profiles").update(values).eq("id", uid));
  return (
    <Card>
      {user.avatar && <Photo bucket="avatars" path={user.avatar} />}
      <T size={20} bold>
        {user.name}
      </T>
      <T>
        {user.phone} {user.email}
      </T>
      <T>
        Groups ·{" "}
        {groups.rows
          .filter((g) => g.member)
          .map((g) => g.name)
          .join(", ")}
      </T>
      {terms.rows
        .filter((t) => !t.ended)
        .map((t) => (
          <T key={t.id}>
            {t.plan_options?.plans?.name} ·{" "}
            {new Date(t.starts).toLocaleDateString()} –{" "}
            {t.expires ? new Date(t.expires).toLocaleDateString() : "Lifetime"}
          </T>
        ))}
      {field("name", "Display name")}
      <B
        label="Save name"
        on={() => {
          if (!v.name?.trim()) throw Error("Enter a display name.");
          return save({ name: v.name.trim() });
        }}
      />
      <B
        label="Change avatar"
        on={async () => {
          const avatar = await upload("avatars", uid);
          if (avatar) await save({ avatar });
        }}
      />
      <B
        label="Register this phone for alerts"
        on={async () => {
          await register(true);
          await save({ alerts: true });
        }}
      />
      <B
        label={"Alerts " + (user.alerts ? "on" : "off")}
        on={async () => {
          await register(!user.alerts);
          await save({ alerts: !user.alerts });
        }}
      />
    </Card>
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
    options = useRows("plan_options", "*,plans(name)"),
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
        {tiers.rows.map((t) => (
          <B
            key={t.id}
            label={t.name}
            primary={tierFilter === t.name}
            on={() => setTier(t.name)}
          />
        ))}
      </Row>
      {field("search", "Search name, email or plan")}
      {state}
      {rows.map((p) => {
        const term = p,
          tier = p.tier;
        const plan = (opt: string | null) =>
          confirmAction("Change membership for " + p.name + "?", () =>
            run(db.rpc("change_plan", { member: p.id, opt })),
          );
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
                {options.rows
                  .filter((o) => o.enabled)
                  .map((o) => (
                    <B
                      key={o.id}
                      label={
                        "Grant / extend " +
                        o.plans.name +
                        " · " +
                        (o.months ? o.months + " mo" : "Lifetime")
                      }
                      on={() => plan(o.id)}
                    />
                  ))}
                <B label="Revoke premium" on={() => plan(null)} />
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
