"use client";

import React, { useEffect, useState } from "react";
import OfficialJobInvoice from "../../components/invoices/OfficialJobInvoice";
import LoggedInUser from "../../components/common/LoggedInUser";

// CW_OFFICIAL_TAX_INVOICE_PAGE_V1

export default function TaxInvoicePage() {
  const [invoice, setInvoice] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadInvoice() {
      try {
        const params = new URLSearchParams(
          window.location.search
        );

        const jobId =
          params.get("jobId") ||
          localStorage.getItem("autofix_selected_job_id");

        if (!jobId) {
          throw new Error("No Job Card selected.");
        }

        const response = await fetch(
          `/api/jobs/invoice-protection?jobId=${encodeURIComponent(jobId)}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || "Unable to retrieve invoice."
          );
        }

        if (!result.issued || !result.invoice) {
          throw new Error(
            "Official invoice has not been issued. Please issue it from the Job Card screen."
          );
        }

        const official = result.invoice;

        if (
          official.source_type !== "JOB_CARD" ||
          official.source_id !== jobId ||
          official.record_classification !== "CENTRAL_ISSUED" ||
          !official.invoice_number ||
          !official.issued_at ||
          !official.zatca_qr_payload
        ) {
          throw new Error("Invalid official invoice record.");
        }

        if (!controller.signal.aborted) {
          setInvoice(official);
        }

      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.message || "Unable to load official invoice."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    async function loadUser() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) return;

        const result = await response.json();

        if (!controller.signal.aborted) {
          setCurrentUser(result.user || result.currentUser || null);
        }
      } catch {
        // Invoice authorization is enforced by its own API.
      }
    }

    loadInvoice();
    loadUser();

    return () => controller.abort();
  }, []);

  return (
    <main className="min-h-screen bg-slate-100">

      <div className="flex items-center justify-between gap-4 border-b bg-white p-4 print:hidden">

        <button
          type="button"
          onClick={() => window.history.back()}
          className="rounded-lg bg-slate-800 px-5 py-2 text-white"
        >
          Back
        </button>

        <LoggedInUser currentUser={currentUser} />

      </div>

      {loading && (
        <div className="p-10 text-center print:hidden">
          Loading official invoice...
        </div>
      )}

      {!loading && error && (
        <div className="mx-auto mt-8 max-w-xl rounded-lg border border-red-300 bg-red-50 p-6 text-center text-red-800 print:hidden">
          <h2 className="mb-2 text-lg font-bold">
            Invoice Unavailable
          </h2>
          <p>{error}</p>
        </div>
      )}

      {!loading && !error && invoice && (
        <OfficialJobInvoice
          invoice={invoice}
          isTaxInvoice={true}
        />
      )}

    </main>
  );
}