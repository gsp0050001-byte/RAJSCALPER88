import { Photo } from "../components/Photo";
import { countLabel, useCatalog } from "./groups";
import { Levels, Chips } from "../components/trading";
import { useLayer } from "../hooks/navigation";
import { useState, useEffect } from "react";
import { View, ToastAndroid } from "react-native";
import {
  T,
  B,
  Card,
  Row,
  usePalette,
  Field,
  Toggle,
  Section,
} from "../components/ui";
import { db, pickImage, saveImage, type Draft } from "../services/db";
import { useRows, useFields, confirmAction } from "../hooks/data";
const statuses = [
  "Active",
  "Target 1 Hit",
  "Target 2 Hit",
  "Stop Loss Hit",
  "Closed",
  "Cancelled",
];
export function Feed({
  uid,
  admin,
  signal,
  group,
  filter,
}: {
  uid: string;
  admin: boolean;
  signal: boolean;
  group: string;
  filter: (s: string) => void;
}) {
  const c = usePalette(),
    [status, pick] = useState("");
  const groups = useCatalog();
  useEffect(() => {
    if (
      group &&
      !groups.loading &&
      !groups.failed &&
      !groups.rows.some(
        (g) => g.id === group && g.enabled && (g.member || admin),
      )
    )
      filter("");
  }, [admin, group, groups.rows, groups.failed, groups.loading, filter]);
  const settings = useRows("app_settings");
  const q = useRows(
    "posts",
    "*,post_groups(group_id),post_images(path),signals(*),reactions(id,emoji,user_id),comments(*)",
  );
  const { v, field } = useFields();
  const items = q.rows
    .filter(
      (p) =>
        !p.deleted &&
        (!group ||
          p.everyone ||
          p.post_groups.some((g: any) => g.group_id === group)) &&
        (!signal || (p.signals && (!status || p.signals.status === status))) &&
        (p.title + " " + p.body)
          .toLowerCase()
          .includes(v.search?.toLowerCase() || ""),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return (
    <>
      <Chips
        items={[
          { id: "", label: "All" },
          ...groups.rows
            .filter((g) => g.enabled && (g.member || admin))
            .map((g) => ({ id: g.id, label: g.name })),
        ]}
        value={group}
        on={filter}
      />
      {field("search", "Search setups and updates")}
      {signal && (
        <Chips
          items={["All", ...statuses]}
          value={status || "All"}
          on={(x) => pick(x === "All" ? "" : x)}
        />
      )}
      {q.state || (!items.length && <T color={c.muted}>No matching posts</T>)}
      {items.map((p) => (
        <Post
          key={p.id}
          p={{
            ...p,
            comments_enabled:
              p.comments_enabled && settings.rows[0]?.comments_enabled,
          }}
          admin={admin}
          uid={uid}
          run={q.run}
        />
      ))}
      {q.more}
    </>
  );
}
function EditChart({
  post,
  uid,
  original,
  run,
}: {
  post: string;
  uid: string;
  original?: string;
  run: (q: PromiseLike<unknown>) => Promise<unknown>;
}) {
  const [preview, setPreview] = useState<string | Draft>("");
  return (
    <>
      <T bold>{preview ? "New chart preview" : "Chart attachment"}</T>
      {(preview || original) && (
        <Photo bucket="charts" path={preview || original!} />
      )}
      <B
        label={original || preview ? "Choose replacement" : "Attach chart"}
        on={async () => {
          const next = await pickImage("charts", uid);
          if (next) setPreview(next);
        }}
      />
      {preview && (
        <Row>
          <B
            label="Save chart"
            primary
            on={async () => {
              const path = await saveImage(preview);
              const table = db.from("post_images");
              const edit = original
                ? table
                    .update({ path })
                    .eq("post_id", post)
                    .eq("path", original)
                : table.insert({ post_id: post, path });
              await run(edit.select("id").single());
              setPreview("");
              ToastAndroid.show("Chart saved", ToastAndroid.SHORT);
            }}
          />
          <B label="Cancel change" on={() => setPreview("")} />
        </Row>
      )}
    </>
  );
}
function Post({ p, admin, uid, run }: any) {
  const c = usePalette(),
    s = p.signals,
    { v, field, set } = useFields(),
    [edit, toggle] = useState(false);
  const update = (patch: any) =>
    run(db.from("posts").update(patch).eq("id", p.id));
  const [moreEmoji, toggleEmoji] = useState(false);
  const [reply, toggleReply] = useState(false);
  useLayer(edit, () => toggle(false));
  useLayer(reply, () => toggleReply(false));
  useLayer(moreEmoji, () => toggleEmoji(false));
  const emojis = Array.from(
    new Set<string>([
      "🔥",
      "🚀",
      "👍",
      ...p.reactions.map((r: any) => r.emoji),
    ]),
  );
  const react = (emoji: string) => {
    const old = p.reactions.find(
      (r: any) => r.user_id === uid && r.emoji === emoji,
    );
    return run(
      old
        ? db.from("reactions").delete().eq("id", old.id)
        : db.from("reactions").insert({ post_id: p.id, emoji }),
    );
  };
  return (
    <Card>
      <Row>
        <T bold>rajscalper88</T>
        <T color={c.gold}>✓ Admin {p.pinned ? "  •  Pinned" : ""}</T>
      </Row>
      <T size={12} color={c.muted}>
        {new Date(p.created_at).toLocaleString()}
      </T>
      <T bold size={18}>
        {p.title}
      </T>
      {s && (
        <T color={s.status === "Stop Loss Hit" ? c.red : c.green} bold>
          {s.symbol} · {s.side} · {s.market} · {s.timeframe} · {s.status}
        </T>
      )}
      {!!p.body && <T>{p.body}</T>}
      {!edit &&
        p.post_images.map((i: any) => (
          <Photo key={i.path} path={i.path} bucket="charts" />
        ))}
      {s && (
        <Levels
          values={[
            s.entry + (s.entry_high ? " – " + s.entry_high : ""),
            s.sl,
            s.target1,
            s.target2,
          ].map(String)}
        />
      )}
      {p.reactions_enabled && (
        <>
          <Row>
            {emojis.map((e) => (
              <B
                key={e}
                label={
                  e + " " + p.reactions.filter((x: any) => x.emoji === e).length
                }
                on={() => react(e)}
              />
            ))}
          </Row>
          <Row>
            <B label="＋ Emoji" on={() => toggleEmoji(!moreEmoji)} />
            {p.comments_enabled && (
              <B
                label={"Comments · " + p.comments.length}
                on={() => toggleReply(!reply)}
              />
            )}
          </Row>
          {moreEmoji && field("emoji", "Custom emoji")}
          {!!v.emoji && <B label="React" on={() => react(v.emoji)} />}
        </>
      )}
      {p.comments_enabled && (reply || !p.reactions_enabled) && (
        <>
          {p.comments.map((x: any) => (
            <Row key={x.id}>
              <T>{x.body}</T>
              {(admin || x.user_id === uid) && (
                <B
                  label="Remove"
                  on={() => run(db.from("comments").delete().eq("id", x.id))}
                />
              )}
            </Row>
          ))}
          {field("comment", "Comment on this post")}
          {!!v.comment && (
            <B
              label="Post comment"
              on={async () => {
                await run(
                  db
                    .from("comments")
                    .insert({ post_id: p.id, body: v.comment }),
                );
                set({});
              }}
            />
          )}
        </>
      )}
      {admin && (
        <>
          <Row>
            <B
              label={p.pinned ? "Unpin" : "Pin"}
              on={() => update({ pinned: !p.pinned })}
            />
            <B label="Edit" on={() => toggle(!edit)} />
            <B
              label="Delete"
              on={() =>
                confirmAction("Remove this post?", () =>
                  update({ deleted: true }),
                )
              }
            />
          </Row>
          {edit && (
            <>
              {p.post_images.length ? (
                p.post_images.map((i: { path: string }) => (
                  <EditChart
                    key={i.path}
                    original={i.path}
                    uid={uid}
                    post={p.id}
                    run={run}
                  />
                ))
              ) : (
                <EditChart uid={uid} post={p.id} run={run} />
              )}
              {field("body", "New description")}
              <B
                label="Update description"
                on={() => update({ body: v.body })}
              />
              <B
                label={
                  p.comments_enabled ? "Disable comments" : "Enable comments"
                }
                on={() => update({ comments_enabled: !p.comments_enabled })}
              />
              {s && (
                <>
                  {["entry", "target1", "target2", "sl"].map((k) =>
                    field(k, "New " + k, true),
                  )}
                  <B
                    label="Update levels"
                    on={() =>
                      run(
                        db
                          .from("signals")
                          .update(
                            Object.fromEntries(
                              ["entry", "target1", "target2", "sl"]
                                .filter((k) => v[k])
                                .map((k) => [k, v[k]]),
                            ),
                          )
                          .eq("id", s.id),
                      )
                    }
                  />
                  <Row>
                    {statuses.map((x) => (
                      <B
                        key={x}
                        label={x}
                        primary={x === s.status}
                        on={() =>
                          confirmAction("Set status to " + x + "?", () =>
                            run(
                              db
                                .from("signals")
                                .update({ status: x })
                                .eq("id", s.id),
                            ),
                          )
                        }
                      />
                    ))}
                  </Row>
                </>
              )}
            </>
          )}
        </>
      )}
    </Card>
  );
}

type Recipient = { id: string; name: string; email?: string; phone?: string };
function ContactSearch({
  selected,
  toggle,
}: {
  selected: Recipient[];
  toggle: (r: Recipient) => void;
}) {
  const [query, setQuery] = useState(""),
    [search, find] = useState("");
  useEffect(() => {
    const h = setTimeout(() => find(query.trim()), 250);
    return () => clearTimeout(h);
  }, [query]);
  const { rows, state, more } = useRows("search_members", "*", {
    search_text: search,
    group_filter: null,
    account_filter: "All",
    plan_filter: null,
  });
  const results = rows.filter((r) => r.enabled);
  return (
    <>
      <Field label="Search name, email or mobile" value={query} on={setQuery} />
      {query.trim() !== search ? (
        <T>Searching…</T>
      ) : (
        <>
          {state ||
            (!results.length && <T>No enabled members on this page.</T>)}
          {results.map((r) => (
            <B
              key={r.id}
              label={r.name + " · " + (r.email || r.phone || r.id.slice(0, 8))}
              primary={selected.some((x) => x.id === r.id)}
              on={() => toggle(r)}
            />
          ))}
          {more}
        </>
      )}
    </>
  );
}
export function Composer({
  uid,
  initialSignal,
  close,
  done,
}: {
  uid: string;
  initialSignal: boolean;
  close: () => void;
  done: () => void;
}) {
  const { v, set, field } = useFields(),
    signal = initialSignal,
    [image, attach] = useState<string | Draft>(""),
    [sell, side] = useState(false);
  const c = usePalette();
  const { rows, run, state } = useCatalog();
  const [audience, pick] = useState("Groups"),
    [picked, choose] = useState<Recipient[]>([]);
  const selected: Recipient[] =
    audience === "Groups"
      ? picked.map((item) => rows.find((g) => g.id === item.id) ?? item)
      : picked;
  const unavailable =
    audience === "Groups" &&
    selected.some((item) => !rows.some((g) => g.id === item.id && g.enabled));
  const [search, find] = useState("");
  const [comments, allowComments] = useState(true),
    [reactions, allowReactions] = useState(true),
    [notify, allowPush] = useState(true);
  const [uploading, busy] = useState(false);
  const settings = useRows("app_settings").rows[0];
  const available = rows.filter(
    (g) =>
      g.enabled && g.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const toggle = (item: Recipient) =>
    choose((list) =>
      list.some((x) => x.id === item.id)
        ? list.filter((x) => x.id !== item.id)
        : [...list, item],
    );
  const everyone = audience === "Everyone";
  const summary = everyone
    ? "all members"
    : selected.length +
      " " +
      (selected.length === 1 ? audience.slice(0, -1) : audience).toLowerCase();
  async function send() {
    if (uploading) throw Error("Wait for the chart preview to load.");
    const title = v.title?.trim(),
      body = v.body?.trim() || "";
    if (!title || title.length > 160)
      throw Error("Enter a title of up to 160 characters.");
    if (!signal && !body) throw Error("Enter a message.");
    if (unavailable) throw Error("Remove unavailable groups before sending.");
    if (!everyone && !selected.length)
      throw Error("Select at least one recipient.");
    if (signal) {
      if (["symbol", "market", "timeframe"].some((k) => !v[k]?.trim()))
        throw Error("Enter a symbol, market and timeframe.");
      const prices = [
        "entry",
        "sl",
        "target1",
        "target2",
        ...(v.entry_high ? ["entry_high"] : []),
      ];
      if (
        prices.some(
          (k) =>
            !/^\d+(\.\d+)?$/.test(v[k]) ||
            !Number.isFinite(+v[k]) ||
            +v[k] <= 0,
        )
      )
        throw Error("Enter positive prices for the entry, stop and targets.");
      if (v.entry_high && +v.entry_high < +v.entry)
        throw Error("Entry high cannot be below the entry price.");
    }
    const ids = Array.from(new Set(selected.map((x) => x.id)));
    await confirmAction(
      "Send “" +
        title +
        "” to " +
        summary +
        "?" +
        (everyone
          ? ""
          : "\n" +
            selected.map((r) => r.email || r.phone || r.name).join(", ")),
      async () => {
        await run(
          db.rpc("send_broadcast", {
            audience,
            contacts: audience === "Members" ? ids : [],
            targets: audience === "Groups" ? ids : [],
            chart: await saveImage(image),
            trade: signal,
            details: {
              ...v,
              title,
              body,
              side: sell ? "SELL" : "BUY",
              comments: !!settings?.comments_enabled && comments,
              reactions,
              notify,
            },
          }),
        );
        ToastAndroid.show("Published to " + summary, ToastAndroid.SHORT);
        done();
      },
    );
  }
  return (
    <>
      <Card>
        <Section
          icon="create-outline"
          title={signal ? "Trade setup" : "Message"}
          description={
            signal
              ? "Add levels and optional analysis."
              : "Write an update for your community."
          }
        />
        {field("title", signal ? "Setup title" : "Title")}
        <Field
          label={signal ? "Analysis (optional)" : "Message"}
          value={v.body || ""}
          multiline
          on={(body) => set((old) => ({ ...old, body }))}
        />
        {signal && (
          <>
            <B label={sell ? "SELL" : "BUY"} on={() => side(!sell)} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {[
                "symbol",
                "market",
                "timeframe",
                "entry",
                "entry_high",
                "sl",
                "target1",
                "target2",
              ].map((k, i) => (
                <View key={k} style={{ flexBasis: "46%", flexGrow: 1, gap: 5 }}>
                  <T color={k === "sl" ? c.red : c.muted} size={12}>
                    {
                      [
                        "Symbol",
                        "Market",
                        "Timeframe",
                        "Entry",
                        "Entry high",
                        "Stop loss",
                        "Target 1",
                        "Target 2",
                      ][i]
                    }
                  </T>
                  {field(
                    k,
                    [
                      "NIFTY",
                      "Index",
                      "5 min",
                      "Price",
                      "Optional",
                      "Price",
                      "Price",
                      "Price",
                    ][i],
                    i >= 3,
                  )}
                </View>
              ))}
            </View>
          </>
        )}
        <B
          label={image ? "Replace chart" : "Attach chart"}
          on={async () => {
            busy(true);
            try {
              attach((await pickImage("charts", uid)) || image);
            } finally {
              busy(false);
            }
          }}
        />
        {uploading && <T>Preparing original image...</T>}
        {!!image && <Photo bucket="charts" path={image} />}

        {!!image && <B label="Remove chart" on={() => attach("")} />}
      </Card>
      <Card>
        <Section
          icon="people-outline"
          title="Recipients"
          description={
            everyone
              ? "Every enabled account can see this post."
              : "Choose " + audience.toLowerCase() + " to receive this post."
          }
        />
        <Row>
          {["Groups", "Members", "Everyone"].map((a) => (
            <B
              key={a}
              primary={a === audience}
              label={a}
              on={() => {
                if (a !== audience) {
                  choose([]);
                  pick(a);
                  find("");
                }
              }}
            />
          ))}
        </Row>
        {!everyone && (
          <>
            <T bold>{selected.length} selected</T>
            {unavailable && (
              <T color={c.red}>
                A selected group is unavailable. Remove it before sending.
              </T>
            )}
            <Row>
              {selected.map((r) => (
                <B
                  key={r.id}
                  label={
                    "× " +
                    (r.email || r.phone || r.name) +
                    (audience === "Groups" &&
                    !rows.some((g) => g.id === r.id && g.enabled)
                      ? " · Unavailable"
                      : "")
                  }
                  on={() => toggle(r)}
                />
              ))}
            </Row>
          </>
        )}
        {audience === "Groups" && (
          <>
            <Field label="Search groups" value={search} on={find} />
            {state || (!available.length && <T>No matching groups</T>)}
            <Row>
              {available.map((g) => (
                <B
                  key={g.id}
                  label={g.name + " · " + countLabel(g)}
                  primary={selected.some((x) => x.id === g.id)}
                  on={() => toggle(g)}
                />
              ))}
            </Row>
          </>
        )}
        {audience === "Members" && (
          <ContactSearch selected={selected} toggle={toggle} />
        )}
      </Card>
      <Card>
        <Section
          icon="options-outline"
          title="Delivery"
          description="Alerts appear in the recipient’s inbox."
        />
        {settings?.comments_enabled ? (
          <Toggle
            label="Allow comments"
            value={comments}
            on={() => allowComments(!comments)}
          />
        ) : (
          <T color={c.muted}>Comments are off in Settings.</T>
        )}
        <Toggle
          label="Allow reactions"
          value={reactions}
          on={() => allowReactions(!reactions)}
        />
        <Toggle
          label="Notify recipients"
          value={notify}
          on={() => allowPush(!notify)}
        />
        <B
          primary
          label={signal ? "Publish signal" : "Send broadcast"}
          on={send}
        />
        <B label="Cancel" on={close} />
      </Card>
    </>
  );
}
