import { useLayer } from "../hooks/navigation";
import { useState } from "react";
import {
  B,
  T,
  Card,
  Row,
  Photo,
  usePalette,
  Field,
  Toggle,
  Section,
  dialog,
} from "../components/ui";
import { db, upload } from "../services/db";
import { useFields, useRows, cash, confirmAction } from "../hooks/data";
export function Plans({ uid, admin }: { uid: string; admin: boolean }) {
  const { rows, state, run } = useRows(
      "plans",
      "*,plan_options(*),plan_groups(*)",
    ),
    groups = useRows("groups"),
    settings = useRows("app_settings").rows[0];
  const { v, set, field } = useFields(),
    [opt, choose] = useState<any>(),
    [proof, attach] = useState(""),
    c = usePalette();
  useLayer(!!opt, () => choose(null));
  if (opt)
    return (
      <Card>
        <T bold size={20}>
          {opt.name} · {cash(opt.price - opt.discount)}
        </T>
        <B label="Change plan" on={() => choose(null)} />
        <T>Pay externally and submit proof for admin review.</T>
        {settings?.upi && <T bold>UPI · {settings.upi}</T>}
        {settings?.qr && <Photo path={settings.qr} bucket="qr" />}
        {settings?.bank && <T>{settings.bank}</T>}
        {!(settings?.upi || settings?.bank || settings?.qr) ? (
          <T>Payment instructions unavailable</T>
        ) : (
          <>
            {field("ref", "Transaction reference")}
            {field("amount", "Paid amount in ₹", true)}
            <T>Payment date</T>
            <Row>
              {[0, 1, 2].map((offset) => {
                const day = new Date(
                  Date.now() - offset * 86400000,
                ).toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
                return (
                  <B
                    key={day}
                    label={offset === 0 ? "Today" : day}
                    primary={v.date === day}
                    on={() => set({ ...v, date: day })}
                  />
                );
              })}
            </Row>
            {field("date", "Other date YYYY-MM-DD")}
            <B
              label={proof ? "Replace screenshot" : "Upload screenshot"}
              on={async () => attach((await upload("proofs", uid)) || proof)}
            />
            {proof && (
              <>
                <Photo bucket="proofs" path={proof} />
                <B
                  primary
                  label="Submit for review"
                  on={async () => {
                    if (
                      !/^\d+(\.\d{1,2})?$/.test(v.amount || "") ||
                      Math.round(+v.amount * 100) !== opt.price - opt.discount
                    )
                      throw Error("Enter the exact paid amount.");
                    if (
                      !/^[A-Z0-9]{6,64}$/i.test(
                        (v.ref || "").replace(/[\s-]/g, ""),
                      )
                    )
                      throw Error("Check the payment reference.");
                    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || ""))
                      throw Error("Select a payment date.");
                    await run(
                      db.rpc("submit_payment", {
                        opt: opt.id,
                        reference: v.ref,
                        paise: Math.round(+v.amount * 100),
                        paid: v.date,
                        image: proof,
                      }),
                    );
                    choose(null);
                    attach("");
                    set({});
                    void dialog(
                      "Pending review",
                      "Track this payment in Profile.",
                    );
                  }}
                />
              </>
            )}
          </>
        )}
      </Card>
    );
  return (
    <>
      {admin && (
        <Card>
          {field("name", "Plan name")}
          {field("benefits", "Benefits")}
          <B
            label="Create plan"
            on={() =>
              run(
                db.from("plans").insert({ name: v.name, benefits: v.benefits }),
              )
            }
          />
        </Card>
      )}
      {state}
      {rows.map((p) => (
        <Card key={p.id}>
          <T bold size={20} color={p.name.includes("Gold") ? c.gold : c.green}>
            {p.name}
          </T>
          <T>{p.benefits || "Community access"}</T>
          {p.plan_options.map((o: any) => (
            <Row key={o.id}>
              <T bold size={17}>
                {cash(o.price - o.discount)} ·{" "}
                {o.months ? o.months + " months" : "Lifetime"}
              </T>
              <B
                label={admin ? (o.enabled ? "Disable" : "Enable") : "Select"}
                primary={!admin}
                on={() =>
                  admin
                    ? run(
                        db
                          .from("plan_options")
                          .update({ enabled: !o.enabled })
                          .eq("id", o.id),
                      )
                    : choose({ ...o, name: p.name })
                }
              />
            </Row>
          ))}
          {admin && (
            <>
              <B
                label={p.enabled ? "Disable plan" : "Enable plan"}
                on={() =>
                  run(
                    db
                      .from("plans")
                      .update({ enabled: !p.enabled })
                      .eq("id", p.id),
                  )
                }
              />
              {field(p.id + "name", "Updated plan name")}
              {field(p.id + "info", "Updated benefits")}
              <B
                label="Save details"
                on={() =>
                  run(
                    db
                      .from("plans")
                      .update({
                        name: v[p.id + "name"] || p.name,
                        benefits: v[p.id + "info"] || p.benefits,
                      })
                      .eq("id", p.id),
                  )
                }
              />
              {!p.free && (
                <>
                  {field(
                    p.id + "m",
                    "Months 1 / 3 / 6 / 12 / 0 lifetime",
                    true,
                  )}
                  {field(p.id + "p", "Price ₹", true)}
                  {field(p.id + "d", "Discount ₹", true)}
                  <B
                    label="Add price option"
                    on={() =>
                      run(
                        db.from("plan_options").insert({
                          plan_id: p.id,
                          months: +v[p.id + "m"],
                          price: Math.round(+v[p.id + "p"] * 100),
                          discount: Math.round(+(v[p.id + "d"] || 0) * 100),
                        }),
                      )
                    }
                  />
                </>
              )}
              <T>Included groups</T>
              <Row>
                {groups.rows.map((g) => {
                  const link = p.plan_groups.find(
                    (l: any) => l.group_id === g.id,
                  );
                  return (
                    <B
                      key={g.id}
                      label={g.name}
                      primary={!!link}
                      on={() =>
                        confirmAction("Change access to " + g.name + "?", () =>
                          run(
                            link
                              ? db
                                  .from("plan_groups")
                                  .delete()
                                  .eq("id", link.id)
                              : db
                                  .from("plan_groups")
                                  .insert({ plan_id: p.id, group_id: g.id }),
                          ),
                        )
                      }
                    />
                  );
                })}
              </Row>
            </>
          )}
        </Card>
      ))}
    </>
  );
}
export function Payments({
  uid,
  admin = false,
}: {
  uid: string;
  admin?: boolean;
}) {
  const { rows, state, run, more } = useRows(
    "payment_requests",
    "*,profiles!payment_requests_user_id_fkey(name,email),plan_options(months,plans(name))",
  );
  const { field, v } = useFields(),
    [show, set] = useState("");
  useLayer(!!show, () => set(""));
  return (
    <>
      <T bold size={18}>
        Payment history
      </T>
      {state}
      {rows
        .sort(
          (a, b) =>
            Number(b.status === "PENDING") - Number(a.status === "PENDING"),
        )
        .map((p) => (
          <Card key={p.id}>
            <T bold>
              {p.status} · {cash(p.amount)} · {p.plan_options?.plans?.name}
            </T>
            <T>
              {p.plan_options?.months === 0
                ? "Lifetime"
                : p.plan_options?.months + " months"}{" "}
              · {p.profiles?.name} {p.profiles?.email} · {p.ref}
            </T>
            <T>
              Paid {p.paid_on} · Submitted{" "}
              {new Date(p.created_at).toLocaleString()}
            </T>
            {!!p.reason && <T>{p.reason}</T>}
            <B label="View proof" on={() => set(p.id === show ? "" : p.id)} />
            {show === p.id && (
              <>
                <Photo bucket="proofs" path={p.proof} />
                {admin && p.user_id !== uid && p.status === "PENDING" && (
                  <>
                    <B
                      primary
                      label="Approve verified credit"
                      on={() =>
                        confirmAction(
                          "Bank credit verified? This activates membership.",
                          () =>
                            run(
                              db.rpc("decide_payment", {
                                request: p.id,
                                approve: true,
                              }),
                            ),
                        )
                      }
                    />
                    {field(p.id, "Rejection reason")}
                    <B
                      label="Reject"
                      on={() =>
                        run(
                          db.rpc("decide_payment", {
                            request: p.id,
                            approve: false,
                            note: v[p.id] || "",
                          }),
                        )
                      }
                    />
                  </>
                )}
              </>
            )}
          </Card>
        ))}
      {more}
    </>
  );
}
export function Settings({ uid }: { uid: string }) {
  const { rows, state, run } = useRows("app_settings"),
    s = rows[0],
    groups = useRows("groups");
  const { v, set } = useFields();
  const [expanded, open] = useState("");
  useLayer(!!expanded, () => open(""));
  if (!s) return state;
  const save = async (patch: Record<string, unknown>) => {
    await run(
      db
        .from("app_settings")
        .update(patch)
        .eq("id", s.id)
        .select("id")
        .single(),
    );
  };
  const input = (key: string, label: string, initial = "", multi = false) => (
    <Field
      label={label}
      value={v[key] ?? initial ?? ""}
      multiline={multi}
      on={(x) => set((old) => ({ ...old, [key]: x }))}
    />
  );
  const name = (key: string) => {
    const n = v[key]?.trim();
    if (!n) throw Error("Enter a group name.");
    if (
      groups.rows.some(
        (g) => g.id !== key && g.name.toLowerCase() === n.toLowerCase(),
      )
    )
      throw Error("Choose a different group name.");
    return n;
  };
  return (
    <>
      <Card>
        <Section
          icon="card-outline"
          title="Payment details"
          description="Members see these instructions when they select a paid plan."
        />
        <T bold size={13}>
          UPI ID
        </T>
        {input("upi", "name@bank", s.upi)}
        <T bold size={13}>
          Bank details
        </T>
        {input("bank", "Account name, number and IFSC", s.bank, true)}
        <B
          primary
          label="Save payment details"
          on={async () => {
            const upi = (v.upi ?? s.upi ?? "").trim(),
              bank = (v.bank ?? s.bank ?? "").trim();
            if (upi && !/^[^\s@]+@[^\s@]+$/.test(upi))
              throw Error("Check the UPI ID.");
            await save({ upi, bank });
            set(({ upi, bank, ...rest }) => rest);
            void dialog(
              "Payment details saved",
              "Members will see your updated instructions.",
            );
          }}
        />
        {s.qr && <Photo bucket="qr" path={s.qr} />}
        <B
          label={s.qr ? "Replace payment QR" : "Upload payment QR"}
          on={async () => {
            const qr = await upload("qr", uid);
            if (qr) await save({ qr });
          }}
        />
      </Card>
      <Card>
        <Section
          icon="chatbubbles-outline"
          title="Community"
          description="When enabled, individual posts can allow comments."
        />
        <Toggle
          label="Allow post comments"
          value={s.comments_enabled}
          on={() => save({ comments_enabled: !s.comments_enabled })}
        />
      </Card>
      <Card>
        <Section
          icon="people-outline"
          title="Groups"
          description="Manage visibility and access. Plans determine membership."
        />
        {input("group", "New group name")}
        <B
          label="Add group"
          primary
          on={async () => {
            await run(db.from("groups").insert({ name: name("group") }));
            set((old) => ({ ...old, group: "" }));
          }}
        />
        {groups.state}
        {groups.rows.map((g) => (
          <GroupItem
            key={g.id}
            group={g}
            active={expanded === g.id}
            toggle={() => open(expanded === g.id ? "" : g.id)}
            run={run}
          />
        ))}
        {groups.more}
      </Card>
    </>
  );
}
function GroupItem({
  group: g,
  active,
  toggle,
  run,
}: {
  group: any;
  active: boolean;
  toggle: () => void;
  run: (q: PromiseLike<any>) => Promise<any>;
}) {
  const [name, change] = useState(g.name as string);
  const c = usePalette();
  const update = (patch: Record<string, unknown>) =>
    run(db.from("groups").update(patch).eq("id", g.id).select("id").single());
  return (
    <Card>
      <Row>
        <T bold>{g.name}</T>
        <T size={13} color={g.enabled ? c.green : c.muted}>
          {g.enabled ? (g.visible ? "Visible" : "Hidden") : "Disabled"}
        </T>
      </Row>
      <B label={active ? "Close group settings" : "Manage group"} on={toggle} />
      {active && (
        <>
          <Field label="Group name" value={name} on={change} />
          <B
            label="Rename"
            on={() => {
              if (!name.trim()) throw Error("Enter a group name.");
              return update({ name: name.trim() });
            }}
          />
          <Toggle
            label="Enable access"
            value={g.enabled}
            on={() => update({ enabled: !g.enabled })}
          />
          <Toggle
            label="List for nonmembers"
            value={g.visible}
            on={() => update({ visible: !g.visible })}
          />
          <B
            label="Delete unused group"
            on={() =>
              confirmAction("Delete " + g.name + "?", () =>
                run(db.from("groups").delete().eq("id", g.id)),
              )
            }
          />
        </>
      )}
    </Card>
  );
}
