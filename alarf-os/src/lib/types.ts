import type { Status } from "./calc";
import type { Rules } from "./cash";
import type { Line } from "./payslip";
export type Project = {
  id: string; no: number; name: string; area: string | null; address: string | null; property_type: string | null; status: Status;
  deal_price: number; target_price: number | null; sale_price: number | null; deal_date: string | null; listed_date: string | null; ready_date: string | null; sold_date: string | null; agreement_end: string | null; poa_end: string | null; agreement_signed: string | null; poa_signed: string | null; spa_date: string | null; loan_date: string | null; paid_date: string | null;
  owner_id: string | null; notes: string | null; spent: number; advance: number; reno_budget: number | null; reno_spent: number; agent_fee: number | null; snp_fee: number | null; mutual_fee: number | null; agent_spent: number; legal_spent: number; finance_spent: number; holding_spent: number; marketing_spent: number; first_spent: string | null; received: number; receipts: number; owner_settled: number; done_costs: string[]; closed_on: string | null; archived_at: string | null; responsible_id: string | null; responsible_name: string | null; owner_name: string | null; owner_phone: string | null; cover_path: string | null; cover?: string;
};
export type Expense = { id: string; project_id: string; spent_on: string; category: string; amount: number; advance: boolean; refund: boolean; no_receipt: boolean; paid_to: string | null; notes: string | null; receipt_path: string | null; voided_at: string | null; void_reason: string | null; receipt?: string };
/** in: from the buyer. refund: back to the buyer. owner: to the owner, out of the sale. */
export type SaleMoney = { id: string; project_id: string; kind: "in" | "refund" | "owner"; on_date: string; amount: number; reference: string | null; notes: string | null; receipt_path: string | null; voided_at: string | null; void_reason: string | null; receipt?: string };
export type Media = { id: string; project_id: string; kind: "before" | "after" | "video"; path: string | null; url: string | null; caption: string | null; src?: string };
export type Doc = { id: string; project_id: string; kind: string; name: string; path: string; created_at: string; src?: string };
export type Voucher = {
  id: string; project_id: string; expense_id: string; no: number; paid_on: string; amount: number; payee: string; payee_id: string | null; payee_bank: string | null; payee_account: string | null;
  method: string; reference: string | null; description: string; slip_path: string | null; voided_at: string | null; void_reason: string | null; created_at: string; slip?: string;
};
/** staff_id is null when the task is for the owner of the company. */
export type Task = { id: string; project_id: string; title: string; notes: string | null; due_on: string | null; staff_id: string | null; done_at: string | null; created_at: string };
/** One line of the history. Written by the database itself, never by the app. */
export type Activity = { id: string; project_id: string; at: string; subject: string; action: "added" | "changed" | "cancelled" | "removed" | "done" | "reopened"; detail: Record<string, unknown> };
export type Person = { id: string; name: string; active: boolean };
export type Owner = { id: string; name: string; phone: string | null; email: string | null; notes: string | null };
export type Staff = {
  id: string; name: string; ic: string | null; position: string | null; phone: string | null; joined_on: string | null; basic: number;
  epf_no: string | null; socso_no: string | null; tax_no: string | null; bank: string | null; account: string | null; active: boolean;
};
export type Payslip = {
  id: string; staff_id: string; no: number; month: string; paid_on: string; method: string; reference: string | null; name: string; ic: string | null; position: string | null; epf_no: string | null; socso_no: string | null; tax_no: string | null; bank: string | null; account: string | null;
  basic: number; earnings: Line[]; deductions: Line[]; employer: Line[]; gross: number; deducted: number; net: number; notes: string | null; voided_at: string | null; void_reason: string | null; created_at: string;
};
export type Settings = { company: string; phone: string | null; handle: string | null; ssm: string | null; address: string | null; bank_name: string | null; bank_account: string | null; logo_path: string | null; targets: Record<string, number>; fy_start: number; last_backup: string | null; cash: Partial<Rules>; logo?: string };
