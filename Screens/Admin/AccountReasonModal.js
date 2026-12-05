import React, { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

export default function AccountReasonModal({ target, onCancel, onConfirm }) {
  const [reason, setReason] = useState("");
  useEffect(() => { setReason(""); }, [target]);
  return <Modal visible={Boolean(target)} transparent animationType="slide" onRequestClose={onCancel}>
    <View style={styles.backdrop}><View style={styles.card}>
      <Text style={styles.heading}>{target?.action === "deny" ? "Rejection reason (admins only)" : "Suspension reason"}</Text>
      <TextInput style={styles.input} accessibilityLabel="Reason" multiline maxLength={2000} value={reason} onChangeText={setReason} />
      <TouchableOpacity disabled={!reason.trim()} style={styles.button} onPress={() => onConfirm(reason.trim())}>
        <Text>{target?.action === "deny" ? "Confirm rejection" : "Confirm suspension"}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.button} onPress={onCancel}><Text>Cancel</Text></TouchableOpacity>
    </View></View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(0,0,0,0.5)" },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16 },
  heading: { fontSize: 16, fontWeight: "700" },
  input: { padding: 12, borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, marginTop: 12 },
  button: { paddingVertical: 12 },
});
