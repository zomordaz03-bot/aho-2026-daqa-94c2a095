/** Acknowledgement is not proof of inbox delivery. Keep generic recovery
 * responses generic, but never advance on an explicit send failure. */
export function codeRequestAccepted(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const outer = value as Record<string, unknown>;
  const data = outer["data"];
  const rows = [outer];
  if (data && typeof data === "object" && !Array.isArray(data)) rows.push(data as Record<string, unknown>);
  if (rows.some(row => row["sent"] === false || row["ok"] === false || row["success"] === false ||
      Boolean(row["error"]) || row["code"] === "EMAIL_PROVIDER_ERROR" || row["reason"] === "EMAIL_PROVIDER_ERROR")) return false;
  return rows.some(row => row["sent"] === true || row["ok"] === true || row["success"] === true ||
    typeof row["expiresInSeconds"] === "number" || typeof row["resendAfterSeconds"] === "number" ||
    typeof row["message"] === "string" && Boolean(row["message"].trim()));
}
