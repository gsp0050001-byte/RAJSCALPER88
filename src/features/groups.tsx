import { Photo } from "../components/Photo";
import { useState } from "react";
import { Text, ToastAndroid, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  B,
  T,
  Section,
  Toggle,
  Field,
  Card,
  Row,
  usePalette,
} from "../components/ui";
import { Badge, Chips } from "../components/trading";
import { db, result, pickImage, saveImage, type Draft } from "../services/db";

import { confirmAction, cash } from "../hooks/data";
import { useLayer } from "../hooks/navigation";

type Pricing = {
  original_price: number | null;
  discount_price: number | null;
  discount_percent: number;
};
export type Group = {
  image_path: string | null;
  is_free: boolean;
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  visible: boolean;
  revision: number;
  member: boolean;
  member_count: number | null;
};
export function useCatalog() {
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["group_catalog"],
    refetchInterval: 20000,
    queryFn: async () => {
      const rows: Group[] = [];
      for (;;) {
        const page: Group[] = await result(
          db
            .rpc("group_directory")
            .order("name")
            .order("id")
            .range(rows.length, rows.length + 199),
        );
        rows.push(...page);
        if (page.length < 200) return rows;
      }
    },
  });
  const rows: Group[] = query.error ? [] : query.data || [];
  async function run(action: PromiseLike<any>) {
    const data = await result(action);
    await cache.invalidateQueries();
    return data;
  }
  const state = query.error ? (
    <B label="Unable to load groups · Retry" on={() => query.refetch()} />
  ) : query.isLoading ? (
    <T>Loading groups…</T>
  ) : !rows.length ? (
    <T>No groups yet</T>
  ) : null;
  return { rows, state, run, loading: query.isLoading, failed: !!query.error };
}
export function Price({ group: g }: { group: Pricing }) {
  const c = usePalette();
  if (g.original_price === null)
    return (
      <T color={c.muted} size={13}>
        Price not set
      </T>
    );
  const discounted =
    g.discount_price !== null && g.discount_price < g.original_price;
  return (
    <Row>
      <T size={21} bold>
        {cash(g.discount_price ?? g.original_price)}
      </T>
      {discounted && (
        <>
          <Text
            style={{
              textDecorationLine: "line-through",
              color: c.muted,
              fontSize: 15,
            }}
          >
            {cash(g.original_price)}
          </Text>
          <Badge label={(g.discount_percent || "<0.01") + "% off"} />
        </>
      )}
    </Row>
  );
}
export const countLabel = (g: Group) =>
  g.member_count === null
    ? ""
    : g.member_count + " " + (g.member_count === 1 ? "member" : "members");
type Editor = { group?: Group };
export function GroupManagement({
  plans,
  uid,
  top,
}: {
  plans: (id?: string) => void;
  uid: string;
  top: () => void;
}) {
  const { rows, state, run, loading, failed } = useCatalog(),
    c = usePalette();
  const [search, find] = useState(""),
    [status, filter] = useState("All"),
    [editor, edit] = useState<Editor | null>(null);
  const [name, setName] = useState(""),
    [description, describe] = useState(""),
    [image, setImage] = useState<string | Draft>("");
  const [enabled, enable] = useState(true),
    [visible, list] = useState(true);
  useLayer(!!editor, () => edit(null));
  function start(group?: Group) {
    setName(group?.name ?? "");
    describe(group?.description ?? "");
    setImage(group?.image_path ?? "");
    enable(group?.enabled ?? true);
    list(group?.visible ?? true);
    top();
    edit({ group });
  }
  const matching = rows.filter(
    (g) =>
      (status === "All" || (status === "Active") === g.enabled) &&
      (g.name + " " + g.description)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const active = rows.filter((g) => g.enabled).length;
  async function persist(g: Group | undefined, patch: Partial<Group>) {
    try {
      const changed = await run(
        (g
          ? db
              .from("groups")
              .update(patch)
              .eq("id", g.id)
              .eq("revision", g.revision)
          : db.from("groups").insert(patch)
        )
          .select("id")
          .maybeSingle(),
      );
      if (!changed)
        throw Error(
          "This group changed elsewhere. Reopen it to see the latest details.",
        );
    } catch (e: any) {
      if (e.code === "23505")
        throw Error("A group with that name already exists.");
      throw e;
    }
  }
  if (editor) {
    const g = editor.group;
    const save = async () => {
      if (!name.trim() || name.trim().length > 100)
        throw Error("Enter a group name of 1 to 100 characters.");
      if (description.trim().length > 2000)
        throw Error("Keep the description within 2,000 characters.");
      await persist(g, {
        name: name.trim(),
        description: description.trim(),
        image_path: (await saveImage(image)) || null,
        enabled,
        visible,
      });
      top();
      edit(null);
      find("");
      filter("All");
      ToastAndroid.show(
        g ? "Group updated" : "Group created",
        ToastAndroid.SHORT,
      );
    };
    return (
      <Card>
        <Section
          icon={g ? "create-outline" : "people-outline"}
          title={g ? "Edit group" : "Create group"}
          description="Manage the group profile. Set prices and validity in Plans Setup."
        />
        <T bold>Group name</T>
        <Field label="Group name" value={name} on={setName} />
        <T bold>Group description</T>
        <Field
          label="What will members receive?"
          value={description}
          on={describe}
          multiline
        />
        {!!image && <Photo bucket="group-images" path={image} />}
        <B
          label={image ? "Replace group image" : "Choose group image"}
          on={async () =>
            setImage((await pickImage("group-images", uid)) || image)
          }
        />
        {!!image && <B label="Remove image" on={() => setImage("")} />}
        <Toggle label="Active" value={enabled} on={() => enable(!enabled)} />
        <T color={c.muted} size={13}>
          Inactive groups pause access and broadcasts. Memberships are retained.
        </T>
        <Toggle
          label="List for nonmembers"
          value={visible}
          on={() => list(!visible)}
        />
        <B primary label={g ? "Save changes" : "Create group"} on={save} />
        <B label="Cancel" on={() => edit(null)} />
      </Card>
    );
  }
  return (
    <>
      <Card>
        <Section
          icon="people-outline"
          title={active + " active · " + (rows.length - active) + " inactive"}
          description="Manage group profiles, availability and subscription plans."
        />
        <B primary label="＋ Create group" on={() => start()} />
        <B label="Manage plan access" on={() => plans()} />
      </Card>
      <Field label="Search groups or descriptions" value={search} on={find} />
      <Chips items={["All", "Active", "Inactive"]} value={status} on={filter} />
      {state || (!matching.length && <T>No matching groups</T>)}
      {!loading &&
        !failed &&
        matching.map((g) => (
          <Card key={g.id}>
            <Row>
              <Badge
                label={g.enabled ? "Active" : "Inactive"}
                tone={g.enabled ? "green" : "muted"}
              />
              <T color={c.muted} size={13}>
                {countLabel(g)}
                {g.visible ? "" : " · Hidden"}
              </T>
            </Row>
            <T bold size={19}>
              {g.name}
            </T>
            {!!g.description && <T color={c.muted}>{g.description}</T>}
            {!!g.image_path && (
              <Photo bucket="group-images" path={g.image_path} />
            )}
            {!g.is_free && <B label="Manage plans" on={() => plans(g.id)} />}
            <View style={{ gap: 8 }}>
              <B primary label="Edit group" on={() => start(g)} />
              <B
                label={g.enabled ? "Deactivate" : "Activate"}
                on={() =>
                  confirmAction(
                    (g.enabled
                      ? "Pause access and broadcasts for "
                      : "Restore access for ") +
                      g.name +
                      "?",
                    async () => {
                      await persist(g, { enabled: !g.enabled });
                      ToastAndroid.show(
                        g.enabled ? "Group deactivated" : "Group activated",
                        ToastAndroid.SHORT,
                      );
                    },
                  )
                }
              />
            </View>
          </Card>
        ))}
    </>
  );
}
