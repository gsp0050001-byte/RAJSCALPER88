import { Photo } from "../components/Photo";
import { Badge, Chips } from "../components/trading";
import { prices } from "../services/pricing";
import { Price, useCatalog } from "./groups";
import { useLayer } from "../hooks/navigation";
import { useState } from "react";
import {
  B,
  T,
  Card,
  Row,
  usePalette,
  Field,
  Toggle,
  Section,
  dialog,
} from "../components/ui";
import { db, upload, pickImage, saveImage, type Draft } from "../services/db";
import { useFields, useRows, cash, confirmAction } from "../hooks/data";
const periods: Record<string, number> = {
  Monthly: 30,
  Quarterly: 90,
  "Half-Yearly": 180,
  Yearly: 365,
  Custom: 0,
};
function money(n: number) {
  return n ? String(n / 100) : "";
}
function current(p: any) {
  return p.plan_options.find((o: any) => o.enabled);
}
function Editor({
  plan,
  group,
  close,
}: {
  plan: any;
  group: string;
  close: (id?: string) => void;
}) {
  const groups = useCatalog(),
    o = current(plan),
    c = usePalette();
  const [name, setName] = useState<string>(plan.name || ""),
    [description, describe] = useState<string>(plan.benefits || ""),
    [gid, select] = useState<string>(plan.group_id || group),
    [kind, period] = useState<string>(o?.period || "Custom"),
    [days, duration] = useState<string>(o?.validity_days?.toString() || ""),
    [original, price] = useState(money(o?.price)),
    [offer, discount] = useState(
      o?.discount ? money(o.price - o.discount) : "",
    ),
    [active, toggle] = useState<boolean>(plan.enabled ?? true);
  let preview: ReturnType<typeof prices> | undefined,
    problem = "";
  try {
    preview = prices(original, offer);
    if (!(preview.discount_price ?? preview.original_price))
      problem = "Paid plans require a positive price.";
  } catch (e: any) {
    problem = e.message;
  }
  return (
    <Card>
      <T size={22} bold>
        {plan.id ? "Edit plan" : "Create plan"}
      </T>
      <T bold>Group</T>
      {groups.state}
      <Chips
        items={groups.rows
          .filter((g) => !g.is_free)
          .map((g) => ({
            id: g.id,
            label: g.name + (g.enabled ? "" : " · Inactive"),
          }))}
        value={gid}
        on={select}
      />
      <T bold>Plan name</T>
      <Field label="Plan name" value={name} on={setName} />
      <T bold>Billing period</T>
      <Chips
        items={Object.keys(periods)}
        value={kind}
        on={(x) => {
          period(x);
          duration(String(periods[x] || ""));
        }}
      />
      <T bold>Validity in days</T>
      <Field number label="Days" value={days} on={duration} />
      <T bold>Original price (₹)</T>
      <Field number label="Original price" value={original} on={price} />
      <T bold>Discount price (₹)</T>
      <Field number label="Optional final price" value={offer} on={discount} />
      {problem
        ? !!(original || offer) && <T color={c.red}>{problem}</T>
        : preview && <Price group={preview} />}
      <T bold>Plan description</T>
      <Field
        multiline
        label="Benefits and access"
        value={description}
        on={describe}
      />
      <Toggle
        label="Available for purchase"
        value={active}
        on={() => toggle(!active)}
      />
      <T color={c.muted}>
        Existing payments and subscriptions keep their original group, price and
        dates.
      </T>
      <B
        label="Save plan"
        primary
        on={async () => {
          if (
            !gid ||
            !name.trim() ||
            name.trim().length > 100 ||
            description.length > 2000
          )
            throw Error(
              "Choose a group, enter a name up to 100 characters and a description up to 2,000 characters.",
            );
          if (!/^\d+$/.test(days) || +days < 1 || +days > 36500)
            throw Error("Enter 1 to 36,500 days.");
          if (!preview || problem) throw Error(problem);
          await groups.run(
            db.rpc("save_plan", {
              pid: plan.id ?? null,
              expected: plan.revision ?? null,
              gid,
              label: name,
              details: description,
              kind,
              days: +days,
              original: preview.original_price,
              offer: preview.discount_price,
              active,
            }),
          );
          close(gid);
          void dialog(
            "Plan saved",
            active
              ? "Available when the group is active."
              : "New purchases are paused.",
          );
        }}
      />
      <B label="Cancel" on={() => close()} />
    </Card>
  );
}
export function Plans({
  uid,
  admin,
  initial,
  top,
}: {
  uid: string;
  admin: boolean;
  initial: string;
  top: () => void;
}) {
  const [group, select] = useState(initial),
    [editing, edit] = useState<any>(null);
  const { rows, state, run } = useRows("plans", "*,plan_options(*)"),
    groups = useCatalog(),
    settings = useRows("app_settings").rows[0],
    terms = useRows("subscriptions", "*,plan_options(group_id,title,plan_id)");
  const { v, set, field } = useFields(),
    [opt, choose] = useState<any>(),
    [proof, attach] = useState<string | Draft>(""),
    c = usePalette();
  const selected = groups.rows.find((g) => g.id === group);
  const close = () => {
    choose(null);
    attach("");
    set({});
    top();
  };
  useLayer(!!group && group !== initial, () => {
    select("");
    top();
  });
  useLayer(!!opt, close);
  useLayer(!!editing, () => edit(null));
  const start = (p: any) => {
    top();
    edit(p);
  };
  if (editing)
    return (
      <Editor
        plan={editing}
        group={group}
        close={(id) => {
          if (id) select(id);
          edit(null);
          top();
        }}
      />
    );
  if (
    opt &&
    (!selected?.enabled ||
      !rows.some(
        (p) => p.enabled && p.group_id === group && current(p)?.id === opt.id,
      ))
  )
    return (
      <Card>
        <T>
          Offer changed or unavailable. Review the latest terms before paying.
        </T>
        <B label="View plans" on={close} />
      </Card>
    );
  if (opt)
    return (
      <Card>
        <T bold size={20}>
          {selected?.name} · {opt.name} · {opt.validity_days} days ·{" "}
          {cash(opt.price - opt.discount)}
        </T>
        <B label="Change plan" on={close} />
        <T>Pay externally and submit proof for admin review.</T>
        {!!settings?.upi && <T bold>UPI · {settings.upi}</T>}
        {!!settings?.qr && <Photo path={settings.qr} bucket="qr" />}
        {!!settings?.bank && <T>{settings.bank}</T>}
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
              label={proof ? "Replace screenshot" : "Choose screenshot"}
              on={async () => attach((await pickImage("proofs", uid)) || proof)}
            />
            {!!proof && (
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
                        image: await saveImage(proof),
                      }),
                    );
                    close();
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
  const offers = rows.filter(
    (p) => p.group_id === group && current(p) && (admin || p.enabled),
  );
  const memberships = terms.rows.filter(
    (t) => !t.ended && t.plan_options?.group_id === group,
  );
  const now = Date.now(),
    active = memberships.find(
      (t) => Date.parse(t.starts) <= now && Date.parse(t.expires) > now,
    );
  if (!group)
    return (
      <>
        <Section
          title={admin ? "Subscription plans" : "Choose a group"}
          icon="layers-outline"
          description={
            admin
              ? "Select a private group to manage its offers."
              : "Compare plans and review your subscriptions."
          }
        />
        {admin && (
          <B
            primary
            label="＋ Create plan"
            on={() => start({ plan_options: [] })}
          />
        )}
        {groups.state}
        {groups.rows.map((g) => (
          <Card key={g.id}>
            {(admin || g.member) && !!g.image_path && (
              <Photo bucket="group-images" path={g.image_path} />
            )}
            <Row>
              <T bold size={20}>
                {g.name}
              </T>
              {(!g.enabled || g.is_free || g.member) && (
                <Badge
                  label={
                    !g.enabled ? "Inactive" : g.is_free ? "Free" : "Member"
                  }
                />
              )}
            </Row>
            {!!g.description && <T color={c.muted}>{g.description}</T>}
            {!g.is_free && (
              <B
                label={
                  admin
                    ? "Manage plans"
                    : g.member
                      ? "View or renew"
                      : "Compare plans"
                }
                primary
                on={() => {
                  select(g.id);
                  top();
                }}
              />
            )}
          </Card>
        ))}
        {admin &&
          rows
            .filter((p) => !p.group_id && !p.free)
            .map((p) => (
              <Card key={p.id}>
                <T bold>{p.name} · Unassigned</T>
                <B label="Assign to group" on={() => start(p)} />
              </Card>
            ))}
      </>
    );
  return (
    <>
      <B
        label="All groups"
        on={() => {
          select("");
          top();
        }}
      />
      {groups.state}
      {!groups.state && !selected && <T>Group unavailable</T>}
      {selected && (
        <>
          <Card>
            <T size={23} bold>
              {selected.name}
            </T>
            {!!selected.description && (
              <T color={c.muted}>{selected.description}</T>
            )}
            {admin && (
              <B
                primary
                label="＋ Create plan"
                on={() => start({ plan_options: [] })}
              />
            )}
          </Card>
          {!admin &&
            memberships.map((t) => {
              const remaining = Math.ceil(
                  (Date.parse(t.expires) - now) / 86400000,
                ),
                future = Date.parse(t.starts) > now;
              return (
                <Card key={t.id}>
                  <Row>
                    <Badge
                      label={
                        future
                          ? "Scheduled"
                          : remaining > 0
                            ? "Active"
                            : "Expired"
                      }
                      tone={remaining > 0 ? "green" : "muted"}
                    />
                    <T bold>{t.plan_options.title}</T>
                  </Row>
                  <T>
                    {new Date(t.starts).toLocaleDateString()} →{" "}
                    {new Date(t.expires).toLocaleDateString()}
                  </T>
                  {!future && remaining > 0 && (
                    <T bold color={c.green}>
                      {remaining} days remaining
                    </T>
                  )}
                </Card>
              );
            })}
          {state ||
            (!offers.length && <T>No plans available for this group.</T>)}
          {offers.map((p) => {
            const o = current(p),
              same = active?.plan_options.plan_id === p.id;
            return (
              <Card key={p.id}>
                <Row>
                  <T bold size={20}>
                    {p.name}
                  </T>
                  {same && <Badge label="Current plan" />}
                  {!p.enabled && <Badge label="Inactive" tone="muted" />}
                </Row>
                <T color={c.muted}>
                  {o.period} · {o.validity_days} days
                </T>
                <Price
                  group={prices(
                    money(o.price),
                    o.discount ? money(o.price - o.discount) : "",
                  )}
                />
                {!!p.benefits && <T>{p.benefits}</T>}
                {!admin && active && (
                  <T color={c.muted}>Added after your last paid term.</T>
                )}
                <B
                  primary
                  label={
                    admin
                      ? "Edit plan"
                      : same
                        ? "Renew"
                        : active
                          ? "Renew with this plan"
                          : "Continue to payment"
                  }
                  on={() => {
                    if (admin) start(p);
                    else {
                      top();
                      choose({ ...o, name: p.name });
                    }
                  }}
                />
              </Card>
            );
          })}
        </>
      )}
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
    "*,profiles!payment_requests_user_id_fkey(name,email),plan_options(months,title,validity_days,groups(name))",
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
              {p.status} · {cash(p.amount)} · {p.plan_options?.groups?.name} ·{" "}
              {p.plan_options?.title}
            </T>
            <T>
              {p.plan_options?.validity_days
                ? p.plan_options.validity_days + " days"
                : p.plan_options?.months === 0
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
export function Settings({ uid, manage }: { uid: string; manage: () => void }) {
  const { rows, state, run } = useRows("app_settings"),
    s = rows[0];
  const { v, set } = useFields();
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
  return (
    <>
      <Card>
        <Section
          icon="people-outline"
          title="Group management"
          description="Create groups, change images and manage visibility."
        />
        <B label="Manage groups" primary on={manage} />
      </Card>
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
    </>
  );
}
