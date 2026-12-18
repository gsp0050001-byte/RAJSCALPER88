import { useState } from "react";
import { View, ScrollView } from "react-native";
import { B, Card, T, Row, usePalette } from "../components/ui";
export function Preview({ initial = "VIP Scalpers" }: { initial?: string }) {
  const [view, set] = useState("Feed"),
    c = usePalette();
  const [count, react] = useState(false),
    [group, select] = useState(initial);
  const prices = [
    31, 32, 29, 24, 27, 32, 25, 20, 18, 15, 20, 23, 19, 16, 21, 27, 25, 29, 36,
    31, 34, 40, 35, 32, 39, 49, 45, 51, 58, 55, 54, 60, 64,
  ];
  return (
    <>
      <T bold color={c.gold}>
        Offline preview · Sample data only
      </T>
      <Row>
        {["Feed", "Dashboard"].map((t) => (
          <B key={t} label={t} primary={t === view} on={() => set(t)} />
        ))}
      </Row>
      {view === "Feed" ? (
        <>
          <ScrollView horizontal>
            <Row>
              {[
                "VIP Scalpers",
                "BankNifty Intraday",
                "Free Community",
                "Gold Swing",
              ].map((t) => (
                <B
                  key={t}
                  label={t}
                  primary={t === group}
                  on={() => select(t)}
                />
              ))}
            </Row>
          </ScrollView>
          <Card>
            <T bold>
              rajscalper88 <T color={c.gold}>✓ Admin</T>
            </T>
            <T bold size={18}>
              {group} · Example setup
            </T>
            <View
              style={{ backgroundColor: c.bg, borderRadius: 12, padding: 10 }}
            >
              <T size={12} color={c.muted}>
                Illustrative chart · 5m
              </T>
              <View style={{ flexDirection: "row", height: 152 }}>
                {prices.slice(1).map((p, i) => {
                  const prev = prices[i],
                    color = p > prev ? c.green : c.red;
                  return (
                    <View
                      key={i}
                      style={{
                        flex: 1,
                        justifyContent: "flex-end",
                        paddingBottom: Math.min(prev, p) * 2 - 14,
                        alignItems: "center",
                      }}
                    >
                      <View
                        style={{ height: 6, width: 1, backgroundColor: color }}
                      />
                      <View
                        style={{
                          height: Math.abs(prev - p) * 2,
                          width: "74%",
                          backgroundColor: color,
                        }}
                      />
                      <View
                        style={{ height: 6, width: 1, backgroundColor: color }}
                      />
                    </View>
                  );
                })}
              </View>
            </View>
            <Row>
              {[
                "Entry   100",
                "Stop   95",
                "Target 1   105",
                "Target 2   110",
              ].map((t, i) => (
                <View
                  key={t}
                  style={{
                    width: "47%",
                    padding: 8,
                    backgroundColor: c.bg,
                    borderRadius: 9,
                  }}
                >
                  <T color={i === 1 ? c.red : c.green}>{t}</T>
                </View>
              ))}
            </Row>
            <Row>
              <B
                label={count ? "🔥 149" : "🔥 148"}
                primary={count}
                on={() => react(!count)}
              />
              <T>🚀 92 👍 56</T>
            </Row>
          </Card>
        </>
      ) : (
        <>
          <Row>
            {[
              ["Total members", "1,482"],
              ["Active VIP", "920"],
              ["Expiring soon", "18"],
              ["Today", "₹28,450"],
            ].map(([t, n]) => (
              <View key={t} style={{ width: "48%" }}>
                <Card>
                  <T size={12}>{t}</T>
                  <T size={20} color={c.green} bold>
                    {n}
                  </T>
                </Card>
              </View>
            ))}
          </Row>
          <T bold size={19}>
            Manage groups & members
          </T>
          {["VIP · Active", "Gold · Active", "Silver · Expired"].map((x, i) => (
            <Card key={x}>
              <T bold>Example member {i + 1}</T>
              <T color={i === 2 ? c.red : c.gold}>{x}</T>
            </Card>
          ))}
        </>
      )}
    </>
  );
}
