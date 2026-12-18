import { Levels, Badge, Chips } from "../components/trading";
import { useState } from "react";
import { View, ScrollView } from "react-native";
import { T, B, Card, Row, Photo, usePalette } from "../components/ui";
import { db, upload } from "../services/db";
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
  const groups = useRows("list_groups");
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
          "All",
          ...groups.rows.filter((g) => g.member || admin).map((g) => g.name),
        ]}
        value={groups.rows.find((g) => g.id === group)?.name || "All"}
        on={(name) =>
          filter(groups.rows.find((g) => g.name === name)?.id || "")
        }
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
function Post({ p, admin, uid, run }: any) {
  const c = usePalette(),
    s = p.signals,
    { v, field, set } = useFields(),
    [edit, toggle] = useState(false);
  const update = (patch: any) =>
    run(db.from("posts").update(patch).eq("id", p.id));
  const [moreEmoji, toggleEmoji] = useState(false);
  const [reply, toggleReply] = useState(false);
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
      {p.post_images.map((i: any) => (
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
export function Composer({ uid }: { uid: string }) {
  const { v, set, field } = useFields(),
    [signal, kind] = useState(false),
    [ids, choose] = useState<string[]>([]),
    [image, attach] = useState(""),
    [sell, side] = useState(false);
  const c = usePalette();
  const { rows, run } = useRows("groups");
  const [expanded, expand] = useState(false);
  const [comments, allowComments] = useState(true),
    [reactions, allowReactions] = useState(true),
    [notify, allowPush] = useState(true);
  if (!expanded)
    return (
      <Row>
        <B
          label="＋ New broadcast"
          on={() => {
            kind(false);
            expand(true);
          }}
        />
        <B
          label="＋ Share signal"
          primary
          on={() => {
            kind(true);
            expand(true);
          }}
        />
      </Row>
    );
  return (
    <Card>
      <Row>
        <T bold size={18}>
          Share chart setup
        </T>
        <B label="Close" on={() => expand(false)} />
      </Row>
      <Row>
        <B label="Broadcast" primary={!signal} on={() => kind(false)} />
        <B label="Signal" primary={signal} on={() => kind(true)} />
      </Row>
      {field("title", "Setup or announcement title")}
      {field("body", "Analysis or message")}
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
        on={async () => attach((await upload("charts", uid)) || image)}
      />
      {image && <Photo bucket="charts" path={image} />}
      <T bold>Audience</T>
      <Row>
        <B label="Everyone" primary={!ids.length} on={() => choose([])} />
        {rows
          .filter((g) => g.enabled)
          .map((g) => (
            <B
              key={g.id}
              label={g.name}
              primary={ids.includes(g.id)}
              on={() =>
                choose(
                  ids.includes(g.id)
                    ? ids.filter((i) => i !== g.id)
                    : [...ids, g.id],
                )
              }
            />
          ))}
      </Row>
      <Row>
        <B
          primary={comments}
          label={"Comments " + (comments ? "on" : "off")}
          on={() => allowComments(!comments)}
        />
        <B
          primary={reactions}
          label={"Reactions " + (reactions ? "on" : "off")}
          on={() => allowReactions(!reactions)}
        />
        <B
          primary={notify}
          label={"Notify " + (notify ? "on" : "off")}
          on={() => allowPush(!notify)}
        />
      </Row>
      <B
        primary
        label={notify ? "Publish and notify" : "Publish quietly"}
        on={() =>
          confirmAction(
            "Publish to " +
              (ids.length ? ids.length + " selected groups" : "ALL members") +
              "?",
            async () => {
              await run(
                db.rpc("publish_post", {
                  details: {
                    ...v,
                    comments,
                    reactions,
                    notify,
                    side: sell ? "SELL" : "BUY",
                  },
                  targets: ids,
                  chart: image,
                  trade: signal,
                }),
              );
              set({});
              attach("");
              expand(false);
            },
          )
        }
      />
    </Card>
  );
}
