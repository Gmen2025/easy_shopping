import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { financeError, financeRequest } from "../../assets/common/finance";

export default function FinanceAccounts({ navigation }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [kind, setKind] = useState("all");
  const [search, setSearch] = useState("");
  const [openMenu, setOpenMenu] = useState("");
  const [reasonTarget, setReasonTarget] = useState(null);
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const guard = useRef(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await financeRequest("admin/accounts");
      if (!Array.isArray(result)) throw new Error("The server returned incomplete account data.");
      setAccounts(result);
      setLoaded(true);
    } catch (failure) { setError(financeError(failure)); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const run = async (operation) => {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setActionError("");
    try { await operation(); }
    catch (failure) {
      if (reasonTarget) setActionError(financeError(failure));
      else Alert.alert("Account action failed", financeError(failure));
    }
    finally { guard.current = false; setBusy(false); }
  };
  const saveAccess = (item, action, message = "") => run(async () => {
    const result = await financeRequest(`accounts/${item.kind}/${item._id}/access`, { method: "put", data: { action, reason: message } });
    if (String(result?.account?._id) !== String(item._id)) throw new Error("The server did not confirm the account change. Refresh before retrying.");
    setReasonTarget(null); setReason(""); setOpenMenu("");
    await load();
  });
  const changeAccess = (item, action) => {
    Alert.alert("Confirm account change", `${action === "reinstate" ? "Reactivate" : action} ${item.name}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Confirm", onPress: () => saveAccess(item, action) },
    ]);
  };
  const showHistory = (item) => run(async () => {
    const result = await financeRequest(`accounts/${item.kind}/${item._id}/audit`);
    if (!Array.isArray(result.events) || result.events.some((event) => !event?._id || !event.action || !event.createdAt || !event.before || !event.after)) {
      throw new Error("The server returned invalid account history.");
    }
    setHistory({ name: item.name, events: result.events });
  });
  const term = search.trim().toLowerCase();
  const filtered = accounts.filter((account) => (kind === "all" || account.kind === kind) && (filter === "all" ||
    (filter === "owned" ? account.isCompanyOwned : !account.isCompanyOwned)) &&
    [account._id, account.name, account.kind, account.email, account.owner?.name, account.owner?.email]
      .some((value) => String(value || "").toLowerCase().includes(term)));
  const stats = [["Total accounts", accounts.length], ["Approved", accounts.filter((a) => a.approvalStatus === "approved").length],
    ["Pending review", accounts.filter((a) => a.approvalStatus === "pending").length],
    ["Denied", accounts.filter((a) => a.approvalStatus === "denied").length]];
  return <View style={styles.screen}><FlatList style={styles.screen} contentContainerStyle={styles.content} data={error ? [] : filtered}
    onRefresh={load} refreshing={loading} keyExtractor={(item) => `${item.kind}:${item._id}`}
    ListHeaderComponent={<>
      <Text style={styles.heading}>Partners & accounts</Text>
      <Text style={styles.subtitle}>Manage stores, drivers and business owners</Text>
      {error ? <TouchableOpacity onPress={load} accessibilityRole="button"><Text style={styles.error}>{error} Tap to retry.</Text></TouchableOpacity> : null}
      {loading && accounts.length === 0 ? <ActivityIndicator /> : null}
      {!error && loaded && <View style={styles.stats}>{stats.map(([label, count]) => <View style={styles.stat} key={label}>
        <Text style={styles.statValue}>{count}</Text><Text style={styles.subtitle}>{label}</Text>
      </View>)}</View>}
      <View style={styles.controls}>
        <Text style={styles.title}>Account management</Text>
        <TextInput style={styles.input} accessibilityLabel="Search accounts" placeholder="Search name, email or account ID"
          value={search} onChangeText={setSearch} />
        <View style={styles.filters}>
          {[["all", "All accounts"], ["owned", "Company-owned"], ["independent", "Independent"]].map(([key, label]) =>
            <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected: filter === key }}
              onPress={() => setFilter(key)} style={[styles.chip, filter === key && styles.chipSelected]}><Text>{label}</Text></TouchableOpacity>)}
        </View>
        <View style={styles.filters}>
          {[["all", "All types"], ["store", "Stores"], ["driver", "Drivers"]].map(([key, label]) =>
            <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected: kind === key }}
              onPress={() => setKind(key)} style={[styles.chip, kind === key && styles.chipSelected]}><Text>{label}</Text></TouchableOpacity>)}
        </View>
        <Text style={styles.note}>Account-level eligibility does not guarantee an available balance or completed verification.</Text>
      </View>
    </>}
    ListEmptyComponent={!loading && !error ? <Text>No matching accounts.</Text> : null}
    renderItem={({ item }) => <View style={styles.card}>
      <View style={styles.cardHeading}><Text style={styles.name}>{item.name}</Text>
        <Text style={[styles.badge, item.approvalStatus === "approved" && styles.approved,
          item.approvalStatus === "pending" && styles.pending, item.approvalStatus === "denied" && styles.denied]}>
          {item.approvalStatus || "Unknown"}</Text></View>
      {item.isSuspended ? <Text style={styles.error}>Account suspended</Text> : null}
      <Text style={styles.note}>{item.kind === "store" ? "Store" : "Driver"} - {item.isCompanyOwned ? "AdduGenet-owned" : "Independent"}</Text>
      <Text style={styles.note}>Account ID: {item._id}</Text>
      <Text style={styles.note}>Account holder: {item.owner?.name || "No linked user"} {item.owner?.email}</Text>
      <View style={styles.eligibility}><Text style={styles.title}>Payout eligibility: {item.payoutEligibility ? item.payoutEligibility.eligible ? "Enabled" : "Disabled" : "Unavailable"}</Text>
        {item.payoutEligibility?.reason ? <Text style={styles.note}>{item.payoutEligibility.reason}</Text> : null}</View>
      <View style={styles.actions}>
        <TouchableOpacity style={styles.dashboard} accessibilityRole="button" accessibilityLabel={`Open ${item.name} business dashboard`}
          onPress={() => navigation.push("AdminAccount", { kind: item.kind, accountId: item._id })}>
          <Text style={styles.dashboardText}>Open dashboard</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.menuButton} accessibilityRole="button" accessibilityLabel={`Actions for ${item.name}`}
          accessibilityState={{ expanded: openMenu === `${item.kind}:${item._id}` }}
          onPress={() => setOpenMenu(openMenu === `${item.kind}:${item._id}` ? "" : `${item.kind}:${item._id}`)}>
          <Text style={styles.dashboardText}>Actions</Text>
        </TouchableOpacity>
      </View>
      {openMenu === `${item.kind}:${item._id}` && <View>
        {[["View profile", "AdminAccount", { view: "profile" }],
          ["Ownership & payout settings", "IncomeDashboard", { admin: true }],
          ["Send notification", "AdminAccount", { view: "notify" }]].map(([label, screen, params]) =>
          <TouchableOpacity key={label} style={styles.menuItem} accessibilityRole="button"
            onPress={() => { setOpenMenu(""); navigation.push(screen, { kind: item.kind, accountId: item._id, ...params }); }}>
            <Text>{label}</Text>
          </TouchableOpacity>)}
        {item.approvalStatus !== "approved" && <MenuAction label="Approve" disabled={busy} onPress={() => changeAccess(item, "approve")} />}
        {item.approvalStatus !== "denied" && <MenuAction label="Reject" disabled={busy} onPress={() => { setActionError(""); setReason(""); setReasonTarget({ item, action: "deny" }); }} />}
        {item.approvalStatus === "denied" && <MenuAction label="Restore to pending" disabled={busy} onPress={() => changeAccess(item, "recover")} />}
        {item.isSuspended
          ? <MenuAction label="Reactivate" disabled={busy} onPress={() => changeAccess(item, "reinstate")} />
          : <MenuAction label="Suspend" disabled={busy} onPress={() => { setActionError(""); setReason(""); setReasonTarget({ item, action: "suspend" }); }} />}
        <MenuAction label="View account history" disabled={busy} onPress={() => showHistory(item)} />
      </View>}
    </View>} />
    <Modal visible={Boolean(reasonTarget)} transparent animationType="slide" onRequestClose={() => setReasonTarget(null)}>
      <View style={styles.modalBackdrop}><View style={styles.modalCard}>
        <Text style={styles.title}>{reasonTarget?.action === "deny" ? "Rejection reason (admins only)" : "Suspension reason"}</Text>
        <TextInput style={styles.input} accessibilityLabel="Reason" multiline maxLength={2000} value={reason} onChangeText={setReason} />
        {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
        <TouchableOpacity style={styles.menuItem} disabled={busy || !reason.trim()} onPress={() => {
          saveAccess(reasonTarget.item, reasonTarget.action, reason.trim());
        }}><Text>{reasonTarget?.action === "deny" ? "Confirm rejection" : "Confirm suspension"}</Text></TouchableOpacity>
        <TouchableOpacity style={styles.menuItem} onPress={() => setReasonTarget(null)}><Text>Cancel</Text></TouchableOpacity>
      </View></View>
    </Modal>
    <Modal visible={Boolean(history)} animationType="slide" onRequestClose={() => setHistory(null)}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.heading}>Account history: {history?.name}</Text>
        <Text style={styles.note}>Showing up to 200 recorded changes. Changes before audit logging are unavailable.</Text>
        {!history?.events.length && <Text style={styles.note}>No recorded changes.</Text>}
        {history?.events.map((event) => <View style={styles.card} key={event._id}>
          <Text style={styles.title}>{event.action}</Text>
          <Text style={styles.note}>{new Date(event.createdAt).toLocaleString()} - {event.actor?.name || event.actor?._id || "Unknown admin"}</Text>
          {event.reason ? <Text style={styles.note}>Reason: {event.reason}</Text> : null}
          <Text style={styles.note}>Approval: {event.before?.approvalStatus || "Not recorded"} to {event.after?.approvalStatus || "Not recorded"}</Text>
          <Text style={styles.note}>Suspended: {String(event.before?.isSuspended ?? "Not recorded")} to {String(event.after?.isSuspended ?? "Not recorded")}</Text>
          <Text style={styles.note}>Company-owned: {String(event.before?.isCompanyOwned ?? "Not recorded")} to {String(event.after?.isCompanyOwned ?? "Not recorded")}</Text>
          <Text style={styles.note}>Payout access: {String(event.before?.payoutsEnabled ?? "Not recorded")} to {String(event.after?.payoutsEnabled ?? "Not recorded")}</Text>
        </View>)}
        <TouchableOpacity style={styles.menuItem} onPress={() => setHistory(null)}><Text>Close</Text></TouchableOpacity>
      </ScrollView>
    </Modal>
  </View>;
}

function MenuAction({ label, ...props }) {
  return <TouchableOpacity style={styles.menuItem} accessibilityRole="button" {...props}><Text>{label}</Text></TouchableOpacity>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f1f2f7" }, content: { padding: 16 },
  heading: { fontSize: 28, fontWeight: "700", color: "#172033" },
  subtitle: { color: "#64748b", marginTop: 6, marginBottom: 14 },
  stats: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  stat: { width: "49%", padding: 16, backgroundColor: "#fff", borderRadius: 12, marginBottom: 10 },
  statValue: { fontSize: 28, fontWeight: "700", color: "#172033" },
  controls: { backgroundColor: "#fff", padding: 16, borderRadius: 12, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: "700", color: "#172033" },
  input: { padding: 12, borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, marginTop: 12 },
  filters: { flexDirection: "row", flexWrap: "wrap", marginTop: 8 },
  chip: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 20, backgroundColor: "#e9edf2", marginRight: 6, marginBottom: 6 },
  chipSelected: { backgroundColor: "#ffce00" }, card: { padding: 16, backgroundColor: "#fff", borderRadius: 12, marginBottom: 12 },
  cardHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontWeight: "700", fontSize: 19, color: "#172033", flexShrink: 1 },
  badge: { overflow: "hidden", backgroundColor: "#e9edf2", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 8 },
  approved: { color: "#087c3d", backgroundColor: "#d9f3e3" },
  pending: { color: "#9a5700", backgroundColor: "#fff1d6" }, denied: { color: "#ad1e1e", backgroundColor: "#fee2e2" },
  note: { color: "#64748b", marginTop: 7 }, eligibility: { borderTopWidth: 1, borderTopColor: "#e2e8f0", marginTop: 12, paddingTop: 12 },
  actions: { flexDirection: "row", alignItems: "stretch", gap: 8, marginTop: 14 },
  dashboard: { flex: 1, backgroundColor: "#ffce00", borderRadius: 8, padding: 12, alignItems: "center" },
  menuButton: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 12 },
  menuItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#e2e8f0" },
  modalBackdrop: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(0,0,0,0.5)" },
  modalCard: { backgroundColor: "#fff", borderRadius: 12, padding: 16 },
  dashboardText: { color: "#172033", fontWeight: "700" }, error: { color: "#b91c1c", paddingVertical: 12 },
});
