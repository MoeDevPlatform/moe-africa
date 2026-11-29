import type { VerificationDocument, VerificationDocumentType } from "@/lib/apiServices";

export const VERIFICATION_DOCUMENT_LABELS: Record<VerificationDocumentType, string> = {
  id: "Government ID", cac: "CAC registration", address_proof: "Proof of address", other: "Other document",
};
export function verificationDocumentTitle(doc: VerificationDocument): string {
  return doc.type === "other" && doc.documentName?.trim() ? doc.documentName.trim() : VERIFICATION_DOCUMENT_LABELS[doc.type] ?? doc.type;
}
export function mapVerificationDocument(raw: Record<string, unknown>): VerificationDocument {
  const type = String(raw.fileType ?? raw.type ?? "other") as VerificationDocumentType;
  return {
    id: Number(raw.id), type,
    status: (raw.status === "accepted" ? "approved" : raw.status ?? "pending") as VerificationDocument["status"],
    fileUrl: typeof raw.fileUrl === "string" ? raw.fileUrl : typeof raw.documentUrl === "string" ? raw.documentUrl : undefined,
    adminNotes: typeof raw.adminNotes === "string" ? raw.adminNotes : typeof raw.notes === "string" ? raw.notes : null,
    uploadedAt: typeof raw.uploadedAt === "string" ? raw.uploadedAt : typeof raw.createdAt === "string" ? raw.createdAt : "",
    // A filename is not a user-provided document name. Never invent missing metadata.
    documentName: typeof raw.documentName === "string" && raw.documentName.trim() ? raw.documentName.trim() : null,
    documentKey: typeof raw.documentKey === "string" ? raw.documentKey : null,
  };
}