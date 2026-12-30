
import { useState } from "react";

import AdminDashboard from "./AdminDashboard";
import AdminDrawCreate from "./AdminDrawCreate";
import AdminDrawManage from "./AdminDrawManage";
import AdminPaymentSettings from "./AdminPaymentSettings";
import AdminReferrals from "./AdminReferrals";
import AdminWallet from "./AdminWallet";
import AdminAccounting from "./AdminAccounting";
import AdminBroadcast from "./AdminBroadcast";
import AdminManualSale from "./AdminManualSale";

type AdminSection =
  | "payments"
  | "wallet"
  | "create-draw"
  | "draw-manage"
  | "payment-settings"
  | "referrals"
  | "accounting"
  | "manual-sale"
  | "bot";

export default function AdminHub() {
  const [section, setSection] =
    useState<AdminSection>("payments");

  return (
    <main className="admin-hub">
      <style>
        {`
          .admin-hub {
            min-height: 100%;
            background: #0b0f14;
            color: #f4f7fb;
          }

          .admin-hub-nav {
            width: 100%;
            max-width: 900px;
            margin: 0 auto;
            padding: 14px 16px 0;
            box-sizing: border-box;
          }

          .admin-hub-brand {
            margin-bottom: 12px;
          }

          .admin-hub-brand strong {
            display: block;
            font-size: 18px;
            line-height: 1.3;
          }

          .admin-hub-brand span {
            display: block;
            margin-top: 3px;
            color: #7f8b98;
            font-size: 12px;
          }

          .admin-hub-tabs {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 8px;
          }

          .admin-hub-tab {
            min-height: 44px;
            padding: 8px;
            border: 1px solid #293442;
            border-radius: 10px;
            background: #111720;
            color: #aeb9c5;
            font: inherit;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
          }

          .admin-hub-tab.active {
            border-color: #dbe3ed;
            background: #e7edf5;
            color: #0b0f14;
          }

          .admin-hub-tab:focus-visible {
            outline: 2px solid #8aa2ff;
            outline-offset: 2px;
          }

          @media (max-width: 900px) {
            .admin-hub-tabs {
              grid-template-columns: repeat(3, minmax(0, 1fr));
            }
          }

          @media (max-width: 560px) {
            .admin-hub-nav {
              padding-left: 12px;
              padding-right: 12px;
            }

            .admin-hub-tabs {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            .admin-hub-tab {
              font-size: 12px;
            }
          }
        `}
      </style>

      <nav
        className="admin-hub-nav"
        aria-label="Admin navigation"
      >
        <div className="admin-hub-brand">
          <strong>Pink UP Admin</strong>
          <span>የዕጣ፣ ክፍያ እና ግብዣ አስተዳደር</span>
        </div>

        <div className="admin-hub-tabs">
          <button
            type="button"
            className={
              section === "payments"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("payments")}
          >
            የክፍያ ማረጋገጫ
          </button>

          <button
            type="button"
            className={
              section === "wallet"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("wallet")}
          >
            💰 Wallet
          </button>

          <button
            type="button"
            className={
              section === "create-draw"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("create-draw")}
          >
            አዲስ ዕጣ ፍጠር
          </button>

          <button
            type="button"
            className={
              section === "draw-manage"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("draw-manage")}
          >
            ዕጣ አስተዳደር
          </button>

          <button
            type="button"
            className={
              section === "payment-settings"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("payment-settings")}
          >
            Telebirr ቁጥር
          </button>

          <button
            type="button"
            className={
              section === "referrals"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("referrals")}
          >
            🎁 ግብዣ አስተዳደር
          </button>

          <button
            type="button"
            className={
              section === "accounting"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("accounting")}
          >
            📊 ሂሳብ
          </button>

          <button
            type="button"
            className={
              section === "manual-sale"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("manual-sale")}
          >
            🧾 ቁጥር መዝግብ
          </button>

          <button
            type="button"
            className={
              section === "bot"
                ? "admin-hub-tab active"
                : "admin-hub-tab"
            }
            onClick={() => setSection("bot")}
          >
            📢 ቦት
          </button>
        </div>
      </nav>

      {section === "payments" ? (
        <AdminDashboard
          onBack={() => setSection("draw-manage")}
        />
      ) : section === "wallet" ? (
        <AdminWallet />
      ) : section === "create-draw" ? (
        <AdminDrawCreate
          onCreated={() => setSection("draw-manage")}
        />
      ) : section === "draw-manage" ? (
        <AdminDrawManage />
      ) : section === "payment-settings" ? (
        <AdminPaymentSettings />
      ) : section === "accounting" ? (
        <AdminAccounting />
      ) : section === "manual-sale" ? (
        <AdminManualSale />
      ) : section === "bot" ? (
        <AdminBroadcast />
      ) : (
        <AdminReferrals />
      )}
    </main>
  );
}
