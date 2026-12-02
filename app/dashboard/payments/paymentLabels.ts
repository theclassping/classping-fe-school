// Indonesian wording for the status and method values the backend sends.
// The list shows a payment's status when there is one, otherwise the invoice's,
// so both sets are covered here.
const STATUS_LABELS: Record<string, string> = {
  submitted: "Menunggu verifikasi",
  payment_submitted: "Menunggu verifikasi",
  completed: "Diterima",
  rejected: "Ditolak",
  unpaid: "Belum dibayar",
  overdue: "Terlambat",
  paid: "Lunas",
};

const METHOD_LABELS: Record<string, string> = {
  cash: "Tunai",
  bank_transfer: "Transfer Bank",
  qris: "QRIS",
  virtual_account: "Virtual Account",
  credit_card: "Kartu Kredit",
  e_commerce: "E-commerce",
};

function label(labels: Record<string, string>, value?: string | null) {
  const key = (value ?? "").trim().toLowerCase();
  // An unknown value is shown as the backend sent it rather than hidden.
  return labels[key] ?? (value?.trim() || "-");
}

export const paymentStatusLabel = (status?: string | null) => label(STATUS_LABELS, status);
export const paymentMethodLabel = (method?: string | null) => label(METHOD_LABELS, method);
