"use client";
import LoggedInUser from "../components/common/LoggedInUser";

import LoginScreen from "../components/auth/LoginScreen";
import SuperUserSetup from "../components/auth/SuperUserSetup";
import Dashboard from "../components/dashboard/Dashboard";
import OdooDesktop from "../components/desktop/OdooDesktop";
import OdooModuleLayout from "../components/desktop/OdooModuleLayout";
import InventoryList from "../components/inventory/InventoryList";
import SmsNotificationModal from "../components/notifications/SmsNotificationModal";
import React, { useState, useEffect, useRef, Suspense } from "react";
import dynamic from "next/dynamic";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import NewJobIntake from "../components/intake/NewJobIntake";
import WorkshopIntake from "../components/intake/WorkshopIntake";
import IntakeModule from "../components/intake/IntakeModule";
import IntakeRecords from "../components/intake/IntakeRecords";
import VehicleDelivery from "../components/intake/VehicleDelivery";
import JobFinancialSummary from "../components/jobs/JobFinancialSummary";
import JobCards from "../components/jobs/JobCards";
import Sales from "../components/accounts/Sales";
import StandaloneSalesInvoice from "../components/accounts/StandaloneSalesInvoice";
import CentralInvoiceRegister from "../components/accounts/CentralInvoiceRegister";
import PartnerWorkshopSalesInvoice from "../components/accounts/PartnerWorkshopSalesInvoice";
import StandaloneSalesInvoiceRecords from "../components/accounts/StandaloneSalesInvoiceRecords";
import PurchaseEntry from "../components/accounts/PurchaseEntry";
import PurchaseRecords from "../components/accounts/PurchaseRecords";
import MonthlyAccountStatement from "../components/accounts/MonthlyAccountStatement";
import CustomerLedger from "../components/accounts/CustomerLedger";
import CustomerStatement from "../components/accounts/CustomerStatement";
import Quotations from "../components/accounts/Quotations";
import QuotationRecords from "../components/accounts/QuotationRecords";
import CustomerRecords from "../components/customers/CustomerRecords";
import QuotationInvoice from "../components/accounts/QuotationInvoice";
import ExpenseEntry from "../components/accounts/ExpenseEntry";
import ExpenseRecords from "../components/accounts/ExpenseRecords";
import ExpenseEdit from "../components/accounts/ExpenseEdit";
import DailyLedger from "../components/Sales/DailyLedger";
import MonthlyLedger from "../components/Sales/MonthlyLedger";
import PartsOrders from "../components/parts-orders/PartsOrders";
import Invoice from "../components/invoices/Invoice";
import {
  Wrench,
  Search,
  Camera,
  User,
  Car,
  Plus,
  ShieldAlert,
  Info,
  X,
  FileDown,
  Loader2,
  DollarSign,
  ClipboardList,
  CheckCircle2,
  LayoutList,
  LayoutGrid,
  ArrowRight,
  Activity,
  Package,
  RefreshCw,
  PlusCircle,
  MinusCircle,
  ShoppingCart,
  Truck,
  Lock,
  ShieldCheck,
  Users,
  Briefcase,
  LogOut,
  KeyRound,
  UserCheck,
  UserPlus,
  Trash2,
  ArrowLeft,
  Calendar,
  Phone,
  Palette,
  Shield,
  CreditCard,
  Layers,
  FileSpreadsheet,
  MessageSquare,
  Copy,
  Send,
} from "lucide-react";

if (typeof window !== "undefined") {
  const originalWarn = console.warn;
  console.warn = (...args) => {
    if (typeof args[0] === "string" && args[0].includes("THREE.Clock")) return;
    originalWarn(...args);
  };
}

const Canvas = dynamic(
  () => import("@react-three/fiber").then((mod) => mod.Canvas),
  { ssr: false },
);

const OrbitControls = dynamic(
  () => import("@react-three/drei").then((mod) => mod.OrbitControls),
  { ssr: false },
);

const DAMAGE_TYPES = {
  ok: {
    label: "Clean",
    color: "#059669",
    cost: 0,
    uiColor:
      "bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200",
  },
  scratch: {
    label: "Scratch",
    color: "#eab308",
    cost: 150,
    uiColor:
      "bg-yellow-100 text-yellow-800 border-yellow-300 hover:bg-yellow-200",
  },
  dent: {
    label: "Large Dent",
    color: "#f97316",
    cost: 300,
    uiColor:
      "bg-orange-100 text-orange-800 border-orange-300 hover:bg-orange-200",
  },
  replace: {
    label: "Replace",
    color: "#dc2626",
    cost: 600,
    uiColor: "bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200",
  },
  light_damage: {
    label: "Light Damage",
    color: "#facc15",
    cost: 100,
    uiColor:
      "bg-yellow-100 text-yellow-800 border-yellow-300 hover:bg-yellow-200",
  },
  medium_damage: {
    label: "Medium Damage",
    color: "#fb923c",
    cost: 250,
    uiColor:
      "bg-orange-100 text-orange-800 border-orange-300 hover:bg-orange-200",
  },
  large_damage: {
    label: "Large Damage",
    color: "#ef4444",
    cost: 400,
    uiColor: "bg-red-100 text-red-800 border-red-300 hover:bg-red-200",
  },
  polish: {
    label: "Polish",
    color: "#3b82f6",
    cost: 75,
    uiColor: "bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200",
  },
};

const getDamageInfo = (status) => DAMAGE_TYPES[status] || DAMAGE_TYPES["ok"];

const WORK_CYCLE_STEPS = [
  { id: "estimation", label: "Estimation" },
  { id: "preparation-demountation", label: "Preparation/Demountation" },
  { id: "denting", label: "Denting" },
  { id: "mechanical-work", label: "Mechanical Work" },
  { id: "electrical-work", label: "Electrical Work" },
  { id: "painting-preparation", label: "Painting Preparation" },
  { id: "painting", label: "Painting" },
  { id: "polishing", label: "Polishing" },
  { id: "handling-completion", label: "Handling/Completion" },
];

const DEFAULT_PANELS = [
  {
    id: "front-bumper",
    name: "1. Front Bumper",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "hood",
    name: "2. Hood / Bonnet",
    status: "scratch",
    assignedTech: "David Smith (Lead Tech)",
  },
  { id: "roof", name: "3. Roof", status: "ok", assignedTech: "" },
  { id: "trunk", name: "4. Trunk / Boot", status: "ok", assignedTech: "" },
  {
    id: "rear-bumper",
    name: "5. Rear Bumper",
    status: "dent",
    assignedTech: "David Smith (Lead Tech)",
  },
  {
    id: "front-left-fender",
    name: "6. Front Left Fender",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "front-right-fender",
    name: "7. Front Right Fender",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "rear-left-fender",
    name: "8. Rear Left Fender / Quarter",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "rear-right-fender",
    name: "9. Rear Right Fender / Quarter",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "front-left-door",
    name: "10. Front Left Door",
    status: "replace",
    assignedTech: "David Smith (Lead Tech)",
  },
  {
    id: "front-right-door",
    name: "11. Front Right Door",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "rear-left-door",
    name: "12. Rear Left Door",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "rear-right-door",
    name: "13. Rear Right Door",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "left-skirt",
    name: "14. Left Side Skirt",
    status: "ok",
    assignedTech: "",
  },
  {
    id: "right-skirt",
    name: "15. Right Side Skirt",
    status: "ok",
    assignedTech: "",
  },
];

const INITIAL_INVENTORY = [
  {
    id: "parts-1",
    name: "Brake Pads Set",
    stock: 12,
    costPrice: 50,
    price: 80,
  },
  {
    id: "parts-2",
    name: "Motor Oil (5L)",
    stock: 25,
    costPrice: 25,
    price: 45,
  },
  {
    id: "parts-3",
    name: "Headlight Assembly",
    stock: 6,
    costPrice: 140,
    price: 220,
  },
  {
    id: "parts-4",
    name: "Spark Plugs (Pack of 4)",
    stock: 18,
    costPrice: 35,
    price: 60,
  },
];

const PAINT_CHEMICALS_INVENTORY = [
  {
    id: "pc-1",
    name: "Alpine White Acrylic Base",
    category: "Paint",
    qty: "45 L",
    hex: "#F8F9FA",
  },
  {
    id: "pc-2",
    name: "Jet Black Metallic Gloss",
    category: "Paint",
    qty: "30 L",
    hex: "#1A1A1A",
  },
  {
    id: "pc-3",
    name: "Formula Red Polyurethane",
    category: "Paint",
    qty: "22 L",
    hex: "#DC2626",
  },
  {
    id: "pc-4",
    name: "Midnight Blue Pearl",
    category: "Paint",
    qty: "18 L",
    hex: "#1E3A8A",
  },
  {
    id: "pc-5",
    name: "Silverstone Grey Metallic",
    category: "Paint",
    qty: "40 L",
    hex: "#6B7280",
  },
  {
    id: "pc-6",
    name: "Racing Yellow High-Gloss",
    category: "Paint",
    qty: "15 L",
    hex: "#EAB308",
  },
  {
    id: "pc-7",
    name: "Emerald Green Mica",
    category: "Paint",
    qty: "12 L",
    hex: "#059669",
  },
  {
    id: "pc-8",
    name: "Sunset Orange Pearl",
    category: "Paint",
    qty: "14 L",
    hex: "#F97316",
  },
  {
    id: "pc-9",
    name: "Titanium Matte Grey",
    category: "Paint",
    qty: "25 L",
    hex: "#4B5563",
  },
  {
    id: "pc-10",
    name: "Polaris Silver Base",
    category: "Paint",
    qty: "35 L",
    hex: "#9CA3AF",
  },
  {
    id: "pc-11",
    name: "Sapphire Blue Metallic",
    category: "Paint",
    qty: "20 L",
    hex: "#2563EB",
  },
  {
    id: "pc-12",
    name: "Burgundy Wine Red",
    category: "Paint",
    qty: "10 L",
    hex: "#831843",
  },
  {
    id: "pc-13",
    name: "Champagne Gold Metallic",
    category: "Paint",
    qty: "18 L",
    hex: "#D97706",
  },
  {
    id: "pc-14",
    name: "Arctic Frost White",
    category: "Paint",
    qty: "28 L",
    hex: "#F3F4F6",
  },
  {
    id: "pc-15",
    name: "Carbon Flash Black",
    category: "Paint",
    qty: "32 L",
    hex: "#111827",
  },
  {
    id: "pc-16",
    name: "Viper Blue Tri-Coat",
    category: "Paint",
    qty: "16 L",
    hex: "#3B82F6",
  },
  {
    id: "pc-17",
    name: "Magma Orange Metallic",
    category: "Paint",
    qty: "11 L",
    hex: "#EA580C",
  },
  {
    id: "pc-18",
    name: "Bordeaux Red Pearl",
    category: "Paint",
    qty: "13 L",
    hex: "#9F1239",
  },
  {
    id: "pc-19",
    name: "Lunar Rock Grey",
    category: "Paint",
    qty: "24 L",
    hex: "#9CA3AF",
  },
  {
    id: "pc-20",
    name: "Estoril Blue Metallic",
    category: "Paint",
    qty: "19 L",
    hex: "#1D4ED8",
  },
  {
    id: "pc-21",
    name: "Nardo Grey Solid",
    category: "Paint",
    qty: "50 L",
    hex: "#6B7280",
  },
  {
    id: "pc-22",
    name: "Lime Lightning Green",
    category: "Paint",
    qty: "8 L",
    hex: "#84CC16",
  },
  {
    id: "pc-23",
    name: "Copper Bronze Metallic",
    category: "Paint",
    qty: "17 L",
    hex: "#B45309",
  },
  {
    id: "pc-24",
    name: "Plasma Purple Gloss",
    category: "Paint",
    qty: "9 L",
    hex: "#7C3AED",
  },
  {
    id: "pc-25",
    name: "Glacier Blue Metallic",
    category: "Paint",
    qty: "21 L",
    hex: "#60A5FA",
  },
  {
    id: "pc-26",
    name: "Epoxy Primer Surfacer",
    category: "Chemical",
    qty: "60 L",
    hex: "#D1D5DB",
  },
  {
    id: "pc-27",
    name: "High-Build Filler Primer",
    category: "Chemical",
    qty: "45 L",
    hex: "#9CA3AF",
  },
  {
    id: "pc-28",
    name: "2K Urethane Clear Coat",
    category: "Chemical",
    qty: "80 L",
    hex: "#FEF3C7",
  },
  {
    id: "pc-29",
    name: "Fast Dry Clear Coat Activator",
    category: "Chemical",
    qty: "35 L",
    hex: "#FEF9C3",
  },
  {
    id: "pc-30",
    name: "Standard Hardener Solution",
    category: "Chemical",
    qty: "50 L",
    hex: "#FEF08A",
  },
  {
    id: "pc-31",
    name: "Acrylic Reducer / Thinner",
    category: "Chemical",
    qty: "100 L",
    hex: "#E5E7EB",
  },
  {
    id: "pc-32",
    name: "Degreaser & Surface Prep",
    category: "Chemical",
    qty: "75 L",
    hex: "#E0F2FE",
  },
  {
    id: "pc-33",
    name: "Silicone Remover Solvent",
    category: "Chemical",
    qty: "40 L",
    hex: "#BAE6FD",
  },
  {
    id: "pc-34",
    name: "Plastic Adhesion Promoter",
    category: "Chemical",
    qty: "25 L",
    hex: "#FCE7F3",
  },
  {
    id: "pc-35",
    name: "Spot Putty Polyester Filler",
    category: "Chemical",
    qty: "30 kg",
    hex: "#78716C",
  },
  {
    id: "pc-36",
    name: "Fiberglass Body Filler",
    category: "Chemical",
    qty: "40 kg",
    hex: "#57534E",
  },
  {
    id: "pc-37",
    name: "Rust Converter Gel",
    category: "Chemical",
    qty: "20 L",
    hex: "#1E293B",
  },
  {
    id: "pc-38",
    name: "Undercoating Rubberized Spray",
    category: "Chemical",
    qty: "55 L",
    hex: "#0F172A",
  },
  {
    id: "pc-39",
    name: "Weld-Through Primer",
    category: "Chemical",
    qty: "18 L",
    hex: "#334155",
  },
  {
    id: "pc-40",
    name: "Masking Liquid Spray",
    category: "Chemical",
    qty: "25 L",
    hex: "#CCFBF1",
  },
  {
    id: "pc-41",
    name: "Blending Solvent Spray",
    category: "Chemical",
    qty: "30 L",
    hex: "#FDF4FF",
  },
  {
    id: "pc-42",
    name: "Professional Gun Cleaner",
    category: "Chemical",
    qty: "65 L",
    hex: "#F3E8FF",
  },
  {
    id: "pc-43",
    name: "Polish Compound Cutting Grade",
    category: "Chemical",
    qty: "40 L",
    hex: "#FFFBEB",
  },
  {
    id: "pc-44",
    name: "Finishing Glaze Polish",
    category: "Chemical",
    qty: "35 L",
    hex: "#FEF3C7",
  },
  {
    id: "pc-45",
    name: "Ceramic Paint Sealant",
    category: "Chemical",
    qty: "20 L",
    hex: "#E0E7FF",
  },
  {
    id: "pc-46",
    name: "Aluminum Filler Paste",
    category: "Chemical",
    qty: "25 kg",
    hex: "#94A3B8",
  },
  {
    id: "pc-47",
    name: "Acid Etch Primer",
    category: "Chemical",
    qty: "28 L",
    hex: "#64748B",
  },
  {
    id: "pc-48",
    name: "Flex Agent for Plastics",
    category: "Chemical",
    qty: "15 L",
    hex: "#F1F5F9",
  },
  {
    id: "pc-49",
    name: "Waterborne Basecoat Blender",
    category: "Chemical",
    qty: "40 L",
    hex: "#E2E8F0",
  },
  {
    id: "pc-50",
    name: "Anti-Static Degreasing Wipe Solution",
    category: "Chemical",
    qty: "50 L",
    hex: "#EFF6FF",
  },
];


export default function Home() {
  const [currentUser, setCurrentUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [setupStatus, setSetupStatus] = useState(null);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function initializeAuthentication() {
      try {
        sessionStorage.removeItem("autofix_current_user");

        const statusResponse = await fetch(
          "/api/auth/setup-status",
          { cache: "no-store" },
        );

        if (!statusResponse.ok) {
          throw new Error(
            "Unable to verify workshop setup status.",
          );
        }

        const statusResult = await statusResponse.json();

        if (cancelled) return;

        if (
          ![
            "setup_required",
            "setup_complete",
            "setup_locked",
          ].includes(statusResult.status)
        ) {
          throw new Error(
            "Workshop setup returned an invalid status.",
          );
        }

        setSetupStatus(statusResult.status);

        if (statusResult.status === "setup_complete") {
          const sessionResponse = await fetch(
            "/api/auth/me",
            { cache: "no-store" },
          );

          if (sessionResponse.ok) {
            const sessionResult =
              await sessionResponse.json();

            if (
              !cancelled &&
              sessionResult.authenticated &&
              sessionResult.user
            ) {
              setCurrentUser(sessionResult.user);
            }
          } else if (sessionResponse.status !== 401) {
            throw new Error(
              "Unable to verify your login session.",
            );
          }
        }
      } catch (error) {
        if (!cancelled) {
          setAuthError(
            error.message ||
              "Authentication initialization failed.",
          );
        }
      } finally {
        if (!cancelled) {
          setAuthReady(true);
        }
      }
    }

    initializeAuthentication();

    return () => {
      cancelled = true;
    };
  }, []);
  const [loginInput, setLoginInput] = useState({ username: "", pin: "" });

  const [registeredUsers, setRegisteredUsers] = useState([]);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editUserForm, setEditUserForm] = useState({
    name: "",
    username: "",
    email: "",
    role: "Mechanic",
  });
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: "",
    username: "",
    email: "",
    pin: "",
    role: "Mechanic",
  });

  const [jobs, setJobs] = useState([]);
  const [cacheOwnerId, setCacheOwnerId] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [panels, setPanels] = useState(
    DEFAULT_PANELS.map((panel) => ({
      ...panel,
      status: "ok",
      assignedTech: "",
      customRepairCost: "",
    })),
  );
  const [selectedPanelId, setSelectedPanelId] = useState("Front-Bumper");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState("list");
  const [activeScreenRaw, setActiveScreenRaw] = useState("desktop");

  // WORKSHOP_MECHANIC_INTAKE_ONLY_V1
  const isMechanic = currentUser?.role === "Mechanic";

  const mechanicAllowedScreens = new Set([
    "workshop-intake",
    "workshop-intake-new",
    "workshop-intake-records",
    "vehicle-delivery",
    "vehicle-delivery-records",
  ]);

  // WORKSHOP_MANAGER_NAVIGATION_V1
  const managerAllowedScreens = new Set([
    "desktop",
    "dashboard",
    "workshop-intake",
    "workshop-intake-records",
    "workshop-intake-new",
    "vehicle-delivery",
    "vehicle-delivery-records",
    "new-job-intake",
    "job-cards",
    "full-job-card",
    "customer-records",
    "quotation",
    "quotation-records",
    "quotation-invoice",
    "expense",
    "expense-records",
    "expense-edit",
    "invoice",
  ]);

  const activeScreen =
    isMechanic && !mechanicAllowedScreens.has(activeScreenRaw)
      ? "workshop-intake"
      :
    currentUser?.role === "Manager" &&
    !managerAllowedScreens.has(activeScreenRaw)
      ? "dashboard"
      : activeScreenRaw;

  const setActiveScreen = (screen) => {
    setActiveScreenRaw((previous) => {
      const next =
        typeof screen === "function"
          ? screen(previous)
          : screen;

      if (
        currentUser?.role === "Manager" &&
        !managerAllowedScreens.has(next)
      ) {
        return "dashboard";
      }

      if (isMechanic && !mechanicAllowedScreens.has(next)) {
        return "workshop-intake";
      }

      return next;
    });
  };
  const [standaloneInvoiceToEdit, setStandaloneInvoiceToEdit] = useState(null);
  const [expenseToEdit, setExpenseToEdit] = useState(null);

  // PURCHASE_EDIT_NAVIGATION_V1
  const [purchaseToEdit, setPurchaseToEdit] = useState(null);
  const [quotationToEdit, setQuotationToEdit] = useState(null);
  const [detailedJobCard, setDetailedJobCard] = useState(null);
  const [printJobCard, setPrintJobCard] = useState(false);

  const [electricalItems, setElectricalItems] = useState([]);
  const [mechanicalItems, setMechanicalItems] = useState([]);

  const handleSetActiveScreen = (screen) => {
    if (screen === "new-job-intake") {
      setSelectedJobId(null);

      setPanels(
        DEFAULT_PANELS.map((panel) => ({
          ...panel,
          status: "ok",
          assignedTech: "",
          customRepairCost: "",
        })),
      );

      setSelectedPanelId("Front-Bumper");
    }

    setActiveScreen(screen);
  };

  const handleBackNavigation = (screen) => {
    if (screen === "dashboard") {
      handleSetActiveScreen("desktop");
      return;
    }

    handleSetActiveScreen(screen);
  };
  const [invoiceJob, setInvoiceJob] = useState(null);
  const [showInvoice, setShowInvoice] = useState(false);
  const [isTaxInvoice, setIsTaxInvoice] = useState(false);

  const invoicePreviousScreenRef = useRef("dashboard");

  // SMS / WhatsApp Simulator Modal State
  const [isSmsModalOpen, setIsSmsModalOpen] = useState(false);
  const [smsJobData, setSmsJobData] = useState(null);

  const [inventory, setInventory] = useState(INITIAL_INVENTORY);
  const [selectedPartId, setSelectedPartId] = useState("");
  const [partQuantity, setPartQuantity] = useState(1);

  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [purchaseForm, setPurchaseForm] = useState({
    supplierName: "",
    partId: "parts-1",
    quantity: 10,
    unitCost: 50,
  });

  const [formData, setFormData] = useState({
    owner: "",
    phone: "",
    email: "",
    model: "",
    company: "",
    make: "",
    year: "",
    color: "",
    plate: "",
    issue: "",
    status: "Inspection & Body Check",
    paymentStatus: "Unpaid",
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      const savedIssue = localStorage.getItem("autofix_intake_issue_draft");

      if (savedIssue !== null) {
        setFormData((prev) => ({
          ...prev,
          issue: savedIssue,
        }));
      }
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const handleFormDataChange = (nextFormData) => {
    setFormData(nextFormData);

    localStorage.setItem(
      "autofix_intake_issue_draft",
      nextFormData.issue || "",
    );
  };

  const activeJob = jobs.find((j) => j.id === selectedJobId);

  const getFormattedDateString = () => {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, "0");
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const year = now.getFullYear();
    return `${day}_${month}_${year}`;
  };

  const handleExportInventoryExcel = () => {
    const dateStr = getFormattedDateString();
    const worksheetData = PAINT_CHEMICALS_INVENTORY.map((item, index) => ({
      "No.": index + 1,
      "Item ID": item.id,
      "Item Name": item.name,
      Category: item.category,
      "Quantity / Stock": item.qty,
      "Color Hex": item.hex,
    }));

    const worksheet = XLSX.utils.json_to_sheet(worksheetData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Store Inventory");
    XLSX.writeFile(workbook, `Store_Stock_${dateStr}.xlsx`);
  };

  const handleExportInventoryPDF = () => {
    const dateStr = getFormattedDateString();
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.setTextColor(37, 99, 235);
    doc.text("AutoFix Pro - Store & Inventory Stock Report", 14, 20);

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated on: ${dateStr.replace(/_/g, "-")}`, 14, 28);

    const tableRows = PAINT_CHEMICALS_INVENTORY.map((item, idx) => [
      idx + 1,
      item.name,
      item.category,
      item.qty,
      item.hex,
    ]);

    autoTable(doc, {
      startY: 35,
      head: [["#", "Item Name", "Category", "Quantity / Stock", "Hex Code"]],
      body: tableRows,
      theme: "striped",
      headStyles: { fillColor: [37, 99, 235] },
    });

    doc.save(`Store_Stock_${dateStr}.pdf`);
  };

  const handleExportJobCardsExcel = () => {
    const dateStr = getFormattedDateString();
    const worksheetData = jobs.map((job, index) => ({
      "No.": index + 1,
      "Job ID": job.id,
      "Customer Name": job.owner,
      Mobile: job.phone,
      Vehicle: `${job.company || ""} ${job.make || ""} ${job.model} (${job.year || ""})`,
      "Plate No.": job.plate,
      "Workshop Status": job.status,
      "Payment Status": job.paymentStatus || "Unpaid",
      Date: job.date,
    }));

    const worksheet = XLSX.utils.json_to_sheet(worksheetData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Job Cards");
    XLSX.writeFile(workbook, `Job_Cards_${dateStr}.xlsx`);
  };

  const handleExportJobCardsPDF = () => {
    const dateStr = getFormattedDateString();
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.setTextColor(37, 99, 235);
    doc.text("AutoFix Pro - All Job Cards Master Report", 14, 20);

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated on: ${dateStr.replace(/_/g, "-")}`, 14, 28);

    const tableRows = jobs.map((job, idx) => [
      idx + 1,
      job.id,
      job.owner,
      `${job.model} (${job.plate})`,
      job.status,
      job.paymentStatus || "Unpaid",
      job.date,
    ]);

    autoTable(doc, {
      startY: 35,
      head: [
        [
          "#",
          "Job ID",
          "Customer",
          "Vehicle & Plate",
          "Status",
          "Payment",
          "Date",
        ],
      ],
      body: tableRows,
      theme: "striped",
      headStyles: { fillColor: [37, 99, 235] },
    });

    doc.save(`Job_Cards_${dateStr}.pdf`);
  };

  const handleExportSalesExcel = () => {
    const dateStr = getFormattedDateString();
    const worksheetData = jobs.map((job, index) => {
      const damageCost = (job.panels || []).reduce(
        (sum, p) => sum + getDamageInfo(p.status).cost,
        0,
      );
      const partsCost = (job.parts || []).reduce(
        (sum, pt) => sum + pt.price,
        0,
      );
      const grandTotal = damageCost + partsCost;

      return {
        "No.": index + 1,
        "Job ID": job.id,
        Customer: job.owner,
        Plate: job.plate,
        "Payment Status": job.paymentStatus || "Unpaid",
        "Invoice Amount (SAR)": grandTotal,
        Date: job.date,
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(worksheetData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Sales History");
    XLSX.writeFile(workbook, `Sales_Invoice_History_${dateStr}.xlsx`);
  };

  const handleExportSalesPDF = async () => {
    const dateStr = getFormattedDateString();

    const fontResponse = await fetch("/fonts/saudi_riyal.ttf");
    const fontBuffer = await fontResponse.arrayBuffer();
    const fontBase64 = btoa(String.fromCharCode(...new Uint8Array(fontBuffer)));

    const doc = new jsPDF();

    doc.addFileToVFS("saudi_riyal.ttf", fontBase64);
    doc.addFont("saudi_riyal.ttf", "SaudiRiyal", "normal");
    doc.setFontSize(18);
    doc.setTextColor(37, 99, 235);
    doc.text("AutoFix Pro - Sales & Invoice History", 14, 20);

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated on: ${dateStr.replace(/_/g, "-")}`, 14, 28);

    let overallRevenue = 0;
    const tableRows = jobs.map((job, idx) => {
      const damageCost = (job.panels || []).reduce(
        (sum, p) => sum + getDamageInfo(p.status).cost,
        0,
      );
      const partsCost = (job.parts || []).reduce(
        (sum, pt) => sum + pt.price,
        0,
      );
      const grandTotal = damageCost + partsCost;
      overallRevenue += grandTotal;

      return [
        idx + 1,
        job.id,
        job.owner,
        job.paymentStatus || "Unpaid",
        `${grandTotal.toFixed(2)}`,
        job.date,
      ];
    });

    autoTable(doc, {
      startY: 35,
      head: [
        ["#", "Job ID", "Customer", "Payment Status", "Invoice Amount", "Date"],
      ],
      body: tableRows,
      theme: "striped",
      headStyles: { fillColor: [37, 99, 235] },

      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 4) {
          data.cell.styles.cellPadding = {
            top: 4,
            right: 4,
            bottom: 4,
            left: 8,
          };
        }
      },

      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === 4) {
          const symbol = "\uE900";

          doc.setFont("SaudiRiyal", "normal");
          doc.setFontSize(10);

          doc.text(
            symbol,
            data.cell.x + 4,
            data.cell.y + data.cell.height / 2 + 3,
          );
        }
      },
    });

    doc.setFontSize(11);
    doc.setTextColor(51, 51, 51);

    const totalY = doc.lastAutoTable.finalY + 10;
    const totalLabel = "Total Accumulated Revenue: ";

    doc.setFont("helvetica", "normal");
    doc.text(totalLabel, 14, totalY);

    const labelWidth = doc.getTextWidth(totalLabel);

    doc.setFont("SaudiRiyal", "normal");
    doc.text("\uE900", 14 + labelWidth, totalY);

    const symbolWidth = doc.getTextWidth("\uE900");

    doc.setFont("helvetica", "normal");
    doc.text(overallRevenue.toFixed(2), 14 + labelWidth + symbolWidth, totalY);

    doc.save(`Sales_Invoice_History_${dateStr}.pdf`);
  };

  useEffect(() => {
    // WORKSHOP_AUTHENTICATED_DATA_LOADING_V1

    setCacheOwnerId(null);

    if (!currentUser?.id) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const loadData = async () => {
      setIsLoading(true);

      try {

        const jobsResponse = await fetch("/api/jobs", {
          cache: "no-store",
          signal: controller.signal
        });
        const jobsResult = await jobsResponse.json();

        if (cancelled) return;

        if (!jobsResponse.ok || !Array.isArray(jobsResult)) {
          throw new Error(jobsResult?.error || "Failed to load jobs");
        }

        const savedJobs = localStorage.getItem("autofix_offline_db");
        const localJobs = savedJobs ? JSON.parse(savedJobs) : [];

        const jobsMap = new Map();

        jobsResult.forEach((job) => {
          jobsMap.set(job.id, job);
        });

        // WORKSHOP_DATABASE_JOB_AUTHORITY_V1
        localJobs.forEach((job) => {
          if (!jobsMap.has(job.id)) return;

          const databaseJob = jobsMap.get(job.id);

          // WORKSHOP_INTAKE_AUTHORITY_V2
          jobsMap.set(job.id, {
            ...databaseJob,
            ...job,
            status: databaseJob.status,

            ...(databaseJob.intake_source ? {
              id: databaseJob.id,
              customer_id: databaseJob.customer_id,
              customerId: databaseJob.customer_id,
              // CW_WALK_IN_JOB_AUTHORITY_V1
              walk_in_customer_id: databaseJob.walk_in_customer_id ?? null,
              walkInCustomerId: databaseJob.walk_in_customer_id ?? null,
              owner: databaseJob.owner,
              phone: databaseJob.phone,
              email: databaseJob.email,
              make: databaseJob.make,
              model: databaseJob.model,
              plate: databaseJob.plate,
              issue: databaseJob.issue,
              date: databaseJob.date,

              approximate_cost: databaseJob.approximate_cost,
              approximateCost: databaseJob.approximate_cost,

              total_cost: databaseJob.total_cost,
              totalCost: databaseJob.total_cost,

              payment_status: databaseJob.payment_status,
              paymentStatus: databaseJob.payment_status || "Unpaid",

              intake_source: databaseJob.intake_source,
              intake_completed_at: databaseJob.intake_completed_at,
              delivered_at: databaseJob.delivered_at,

              created_at: databaseJob.created_at,
              createdAt: databaseJob.created_at,

              intake_date: databaseJob.intake_date,
              intakeDate: databaseJob.intake_date,

              intake_time: databaseJob.intake_time,
              intakeTime: databaseJob.intake_time,
            } : {}),
          });
        });

        const mergedJobs = Array.from(jobsMap.values()).map((job) => ({
          ...job,
          panels: Array.isArray(job.panels) && job.panels.length > 0
            ? job.panels
            : DEFAULT_PANELS.map((panel) => ({
                ...panel,
                status: "ok",
                assignedTech: "",
                customRepairCost: "",
              })),
        }));

        setJobs(mergedJobs);
        setCacheOwnerId(currentUser.id);

        if (mergedJobs.length > 0) {
          setSelectedJobId(mergedJobs[0].id);
          setPanels(mergedJobs[0].panels || DEFAULT_PANELS);
        } else {
          setSelectedJobId(null);
          setPanels(DEFAULT_PANELS);
        }

        const savedInventory = localStorage.getItem("autofix_inventory_db");
        if (savedInventory) setInventory(JSON.parse(savedInventory));

        const savedPOs = localStorage.getItem("autofix_purchase_orders_db");
        if (savedPOs) setPurchaseOrders(JSON.parse(savedPOs));
      } catch (err) {
        if (!cancelled && err.name !== "AbortError") {
          console.error("Data Loading Error:", err);
        }
      }

      if (!cancelled) {
        setIsLoading(false);
      }
    };

    loadData();

    return () => {
      cancelled = true;
      controller.abort();
    };

  }, [currentUser?.id, currentUser?.role]);

  // WORKSHOP_PERSISTENT_CACHE_SYNC_V2
  useEffect(() => {
    if (
      !currentUser?.id ||
      cacheOwnerId !== currentUser.id ||
      isLoading
    ) {
      return;
    }

    try {
      localStorage.setItem(
        "autofix_offline_db",
        JSON.stringify(jobs)
      );
    } catch (cacheError) {
      console.warn(
        "Persistent job cache update failed:",
        cacheError
      );
    }
  }, [jobs, isLoading, currentUser?.id, cacheOwnerId]);

  // WORKSHOP_INTAKE_JOB_SYNC_V1
  useEffect(() => {
    if (!currentUser?.id || activeScreen !== "job-cards") return;

    let cancelled = false;

    async function refreshWorkshopJobs() {
      setIsLoading(true);

      try {
        const response = await fetch("/api/jobs", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            result?.error || "Unable to refresh Job Cards."
          );
        }

        if (cancelled) return;

        setJobs((previousJobs) => {
          const jobsMap = new Map(
            previousJobs.map((job) => [job.id, job])
          );

          result.forEach((row) => {
            const previous = jobsMap.get(row.id);

            if (row.intake_source) {
              jobsMap.set(row.id, {
                ...row,
                ...previous,

                id: row.id,
                customer_id: row.customer_id,
                owner: row.owner,
                phone: row.phone,
                email: row.email,
                make: row.make,
                model: row.model,
                plate: row.plate,
                issue: row.issue,
                date: row.date,

                payment_status: row.payment_status,
                created_at: row.created_at,
                intake_date: row.intake_date,
                intake_time: row.intake_time,
                intake_completed_at: row.intake_completed_at,
                delivered_at: row.delivered_at,

                customerId: row.customer_id,
                approximateCost: row.approximate_cost,
                approximate_cost: row.approximate_cost,
                totalCost: row.total_cost,
                total_cost: row.total_cost,
                intake_source: row.intake_source,

                paymentStatus:
                  row.payment_status || "Unpaid",

                createdAt: row.created_at,
                intakeDate: row.intake_date,
                intakeTime: row.intake_time,

                panels: Array.isArray(previous?.panels)
                  ? previous.panels
                  : Array.isArray(row.panels) &&
                    row.panels.length > 0
                    ? row.panels
                    : DEFAULT_PANELS.map((panel) => ({
                        ...panel,
                        status: "ok",
                        assignedTech: "",
                        customRepairCost: "",
                      })),

                parts:
                  previous?.parts ||
                  row.parts ||
                  [],

                electricalItems:
                  previous?.electricalItems ||
                  row.electrical_items ||
                  [],

                mechanicalItems:
                  previous?.mechanicalItems ||
                  row.mechanical_items ||
                  [],
              });
            } else if (!previous) {
              jobsMap.set(row.id, {
                ...row,
                createdAt: row.created_at,
                intakeDate: row.intake_date,
                intakeTime: row.intake_time,
                paymentStatus:
                  row.payment_status || "Unpaid",
                electricalItems:
                  row.electrical_items || [],
                mechanicalItems:
                  row.mechanical_items || [],
              });
            }
          });

          const databaseJobIds = new Set(
            result.map((row) => row.id)
          );

          return Array.from(jobsMap.values()).filter(
            (job) => databaseJobIds.has(job.id)
          );
        });

      } catch (error) {
        if (!cancelled) {
          console.error("Job synchronization error:", error);
          alert("Unable to refresh Job Cards. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    refreshWorkshopJobs();

    return () => {
      cancelled = true;
    };
  }, [activeScreen]);

  // CW_AUTHENTICATED_CUSTOMER_LOADING_V1
  useEffect(() => {
    setCustomers([]);

    if (!authReady || !currentUser?.id) return;

    let cancelled = false;
    const controller = new AbortController();

    const loadCustomers = async () => {
      try {
        const response = await fetch("/api/crm/customers", {
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (cancelled) return;

        if (!response.ok || !Array.isArray(result)) {
          console.error("Customer API Error:", result);
          return;
        }

        setCustomers(result);
      } catch (error) {
        if (!cancelled && error.name !== "AbortError") {
          console.error("Failed to load customers:", error);
        }
      }
    };

    loadCustomers();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [authReady, currentUser?.id, currentUser?.role]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: loginInput.username,
          password: loginInput.pin,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.user) {
        throw new Error(
          result.error || "Invalid username or password.",
        );
      }

      setCurrentUser(result.user);
      setLoginInput({ username: "", pin: "" });
      setActiveScreenRaw(result.user.role === "Mechanic" ? "workshop-intake" : "desktop");
    } catch (error) {
      alert(error.message || "Login failed.");
    }
  };
  const handleLogout = async () => {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Logout failed.");
      }

      setCurrentUser(null);
      setLoginInput({ username: "", pin: "" });
      sessionStorage.removeItem("autofix_current_user");
    } catch (error) {
      alert(
        error.message ||
          "Unable to log out. Please try again.",
      );
    }
  };
  const handleDeleteJob = async (jobId) => {
    // WORKSHOP_MANAGER_DELETE_PROTECTION_V1
    if (currentUser?.role === "Manager") {
      alert("Managers are not permitted to delete Job Cards.");
      return;
    }

    const jobToDelete = jobs.find((job) => job.id === jobId);

    if (!jobToDelete) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete job ${jobToDelete.id}?\n\nThis will permanently remove the vehicle from the active garage list.`,
    );

    if (!confirmed) return;

    try {
      const response = await fetch(
        `/api/jobs?id=${encodeURIComponent(jobId)}`,
        {
          method: "DELETE",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to delete job");
      }

      const updatedJobs = jobs.filter((job) => job.id !== jobId);

      setJobs(updatedJobs);
      localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

      if (selectedJobId === jobId) {
        setSelectedJobId(updatedJobs.length > 0 ? updatedJobs[0].id : null);

        if (updatedJobs.length > 0) {
          setPanels(updatedJobs[0].panels || DEFAULT_PANELS);
        } else {
          setPanels(DEFAULT_PANELS);
        }
      }
    } catch (error) {
      console.error("Failed to delete job:", error);
      alert("Failed to delete job. Please try again.");
    }
  };

  const loadWorkshopUsers = async () => {
    const response = await fetch("/api/users/list", {
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok || !Array.isArray(result.users)) {
      throw new Error(
        result.error || "Unable to load staff accounts.",
      );
    }

    setRegisteredUsers(result.users);
  };

  useEffect(() => {
    if (
      !isUserModalOpen ||
      currentUser?.role !== "Super User"
    ) {
      return;
    }

    let cancelled = false;

    async function refreshStaffList() {
      try {
        const response = await fetch("/api/users/list", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok || !Array.isArray(result.users)) {
          throw new Error(
            result.error || "Unable to load staff accounts.",
          );
        }

        if (!cancelled) {
          setRegisteredUsers(result.users);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Staff list error:", error);
          alert(
            error.message ||
              "Unable to load staff accounts.",
          );
        }
      }
    }

    refreshStaffList();

    return () => {
      cancelled = true;
    };
  }, [
    isUserModalOpen,
    currentUser?.id,
    currentUser?.role,
  ]);

  const handleCreateUserSubmit = async (e) => {
    e.preventDefault();

    if (currentUser?.role !== "Super User") {
      alert("Super User access required.");
      return;
    }

    try {
      const response = await fetch("/api/users/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: newUserForm.name,
          username: newUserForm.username,
          email: newUserForm.email,
          password: newUserForm.pin,
          role: newUserForm.role,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to create staff account.",
        );
      }

      setNewUserForm({
        name: "",
        username: "",
        email: "",
        pin: "",
        role: "Mechanic",
      });

      await loadWorkshopUsers();

      alert(
        `Successfully created user: ${result.user.name}`,
      );
    } catch (error) {
      alert(
        error.message || "Unable to create staff account.",
      );
    }
  };

  const handleEditUser = async (event) => {
    event.preventDefault();

    if (
      !editTarget ||
      editBusy ||
      currentUser?.role !== "Super User"
    ) {
      return;
    }

    setEditBusy(true);

    try {
      const response = await fetch("/api/users/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: editTarget.id,
          name: editUserForm.name,
          username: editUserForm.username,
          email: editUserForm.email,
          role: editUserForm.role,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to update staff account."
        );
      }

      await loadWorkshopUsers();

      if (editTarget.id === currentUser?.id) {
        const sessionResponse = await fetch("/api/auth/me", {
          cache: "no-store",
        });

        if (sessionResponse.ok) {
          const sessionResult = await sessionResponse.json();

          if (
            sessionResult.authenticated &&
            sessionResult.user
          ) {
            setCurrentUser(sessionResult.user);
          }
        }
      }

      setEditTarget(null);

      alert(
        `Staff account updated successfully: ${result.user.name}`
      );
    } catch (error) {
      alert(
        error.message || "Unable to update staff account."
      );
    } finally {
      setEditBusy(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();

    if (!resetTarget || resetBusy || currentUser?.role !== "Super User") {
      return;
    }

    if (resetPassword.length < 12 || resetPassword.length > 128) {
      alert("Password must contain 12ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“128 characters.");
      return;
    }

    if (resetPassword !== resetConfirm) {
      alert("New password and confirmation do not match.");
      return;
    }

    setResetBusy(true);

    try {
      const response = await fetch("/api/users/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: resetTarget.id,
          newPassword: resetPassword,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Password reset failed.");
      }

      const changedOwnPassword = resetTarget.id === currentUser?.id;

      setResetPassword("");
      setResetConfirm("");
      setResetTarget(null);

      alert(
        changedOwnPassword
          ? "Your password was changed. Please log out and sign in again with the new password."
          : `Password reset successfully for ${result.user.name}.`
      );
    } catch (error) {
      alert(error.message || "Unable to reset password.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleDeleteUser = async (userId) => {
    if (currentUser?.role !== "Super User") {
      alert("Super User access required.");
      return;
    }

    const target = registeredUsers.find(
      (user) => user.id === userId,
    );

    if (!target || !target.is_active) return;

    if (
      target.id === currentUser.id ||
      target.username === "admin"
    ) {
      alert("The administrator account is protected.");
      return;
    }

    if (
      !window.confirm(
        `Deactivate staff account ${target.name}?`,
      )
    ) {
      return;
    }

    try {
      const response = await fetch("/api/users/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to deactivate account.",
        );
      }

      await loadWorkshopUsers();

      alert(`Account deactivated: ${target.name}`);
    } catch (error) {
      alert(
        error.message || "Unable to deactivate account.",
      );
    }
  };
  const handleSelectJob = (job) => {
    setSelectedJobId(job.id);
    setPanels(job.panels || DEFAULT_PANELS);
  };

  const handleOpenFullJobCard = (job, shouldPrint = false) => {
    setDetailedJobCard(job);
    setPrintJobCard(shouldPrint);
    setActiveScreen("full-job-card");
  };

  // WORKSHOP_INVOICE_GENERATION_PROTECTION_V1
  const registerInvoiceProtection = async (job) => {
    try {
      if (!job?.id) {
        throw new Error("Job Card number is required.");
      }

      const response = await fetch("/api/jobs/invoice-protection", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ jobId: job.id }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Invoice protection registration failed."
        );
      }

      // CW_CENTRAL_JOB_INVOICE_FRONTEND_V1
      if (
        !result.invoice ||
        !result.invoice.invoice_number ||
        !result.invoice.zatca_qr_payload
      ) {
        throw new Error("Official invoice data is missing.");
      }

      return result.invoice;
    } catch (error) {
      console.error("Invoice protection:", error);
      alert(error.message || "Invoice generation blocked.");
      return false;
    }
  };

  const handleProtectedInvoicePrint = async () => {
    if (!invoiceJob?.officialInvoice) {
      if (!window.confirm(
        "Issue the official invoice? The confirmed invoice cannot be modified after issuance."
      )) {
        return;
      }
    }

    const officialInvoice =
      await registerInvoiceProtection(invoiceJob);

    if (!officialInvoice) return;

    setInvoiceJob({
      ...invoiceJob,
      officialInvoice,
      invoice_no: officialInvoice.invoice_number,
      invoiceGeneratedAt: officialInvoice.issued_at,
    });

    alert(
      "Official invoice registered: " +
      officialInvoice.invoice_number
    );
  };

  const handleOpenInvoice = async (job, taxInvoice = false) => {
    if (job?.quotation_id) {
      try {
        const response = await fetch("/api/quotations");
        const quotations = await response.json();

        if (!response.ok) {
          throw new Error(
            quotations?.error || "Failed to load quotation details.",
          );
        }

        const quotation = Array.isArray(quotations)
          ? quotations.find(
              (item) => String(item.id) === String(job.quotation_id),
            )
          : null;

        if (!quotation) {
          throw new Error("Original quotation could not be found.");
        }

        setQuotationToEdit({
          ...quotation,
          invoice_no: job.invoice_no,
          invoice_date: job.invoice_date,
          invoice_source_screen: activeScreen,
        });

        setActiveScreen("quotation-invoice");
        return;
      } catch (error) {
        console.error("Open quotation invoice error:", error);
        alert(error.message || "Failed to open quotation invoice.");
        return;
      }
    }

    invoicePreviousScreenRef.current = activeScreen;

    window.history.pushState(
      { carWorkshopInvoice: true },
      "",
      window.location.href,
    );

    // CW_JOB_INVOICE_AUTO_RETRIEVAL_V1
    let officialInvoice = null;

    try {
      const response = await fetch(
        `/api/jobs/invoice-protection?jobId=${encodeURIComponent(job.id)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to retrieve official invoice."
        );
      }

      if (result.issued) {
        if (
          !result.invoice ||
          !result.invoice.invoice_number ||
          !result.invoice.zatca_qr_payload ||
          result.invoice.source_id !== job.id ||
          result.invoice.source_type !== "JOB_CARD"
        ) {
          throw new Error("Invalid official invoice record.");
        }

        officialInvoice = result.invoice;
      }

    } catch (error) {
      console.error("Official invoice retrieval:", error);
      alert(error.message || "Unable to open invoice.");
      return;
    }

    setInvoiceJob({
      ...job,
      officialInvoice,
      ...(officialInvoice
        ? {
            invoice_no: officialInvoice.invoice_number,
            invoiceGeneratedAt: officialInvoice.issued_at,
          }
        : {}),
    });
    setIsTaxInvoice(taxInvoice);
    setActiveScreen("invoice");
  };

  useEffect(() => {
    const handleBrowserBack = () => {
      if (activeScreen === "invoice") {
        setActiveScreen(invoicePreviousScreenRef.current || "job-cards");
        setInvoiceJob(null);
        setIsTaxInvoice(false);
      }
    };

    window.addEventListener("popstate", handleBrowserBack);

    return () => {
      window.removeEventListener("popstate", handleBrowserBack);
    };
  }, [activeScreen]);

  useEffect(() => {
    if (!printJobCard || activeScreen !== "full-job-card" || !detailedJobCard) {
      return;
    }

    const timer = setTimeout(() => {
      window.print();
      setPrintJobCard(false);
    }, 300);

    return () => clearTimeout(timer);
  }, [printJobCard, activeScreen, detailedJobCard]);

  const handleConfirmElectricalItem = (item) => {
    setElectricalItems((currentItems) => {
      const exists = currentItems.some(
        (currentItem) => currentItem.id === item.id,
      );

      if (exists) {
        return currentItems.map((currentItem) =>
          currentItem.id === item.id ? item : currentItem,
        );
      }

      return [...currentItems, item];
    });
  };

  const handleConfirmMechanicalItem = (item) => {
    setMechanicalItems((currentItems) => {
      const exists = currentItems.some(
        (currentItem) => currentItem.id === item.id,
      );

      if (exists) {
        return currentItems.map((currentItem) =>
          currentItem.id === item.id ? item : currentItem,
        );
      }

      return [...currentItems, item];
    });
  };

  const handleOpenSmsModal = (job, e) => {
    if (e) e.stopPropagation();
    setSmsJobData(job);
    setIsSmsModalOpen(true);
  };

  const generateSmsText = (job) => {
    if (!job) return "";

    const damageCost = (job.panels || []).reduce(
      (sum, p) => sum + getDamageInfo(p.status).cost,
      0,
    );

    const partsCost = (job.parts || []).reduce((sum, pt) => sum + pt.price, 0);

    const grandTotal = damageCost + partsCost;

    let text = `Hello ${job.owner}, here is an update from AutoFix Pro regarding your vehicle (${job.model} - ${job.plate}).\n\n`;

    text += `Current Workshop Status: ${job.status.toUpperCase()}\n`;
    text += `Total Repair Estimate: SAR${grandTotal.toFixed(2)}\n`;
    text += `Payment Status: ${job.paymentStatus || "Unpaid"}\n\n`;

    if (job.status === "Ready for Pickup") {
      text += `ÃƒÂ°Ã…Â¸Ã…Â¡Ã¢â‚¬â€ Your vehicle is fully ready for pickup! Please visit our workshop at your earliest convenience.\n\n`;
    } else {
      text += `ÃƒÂ°Ã…Â¸Ã¢â‚¬ÂÃ‚Â§ Our team is actively processing your vehicle repair.\n\n`;
    }

    text += `Thank you for choosing AutoFix Pro!`;

    return text;
  };

  const updatePanelDamage = (panelId, newStatus) => {
    const updatedPanels = panels.map((panel) =>
      panel.id === panelId
        ? {
            ...panel,
            status: newStatus,
          }
        : panel,
    );

    setPanels(updatedPanels);

    if (selectedJobId) {
      const updatedJobs = jobs.map((job) =>
        job.id === selectedJobId
          ? {
              ...job,
              panels: updatedPanels,
            }
          : job,
      );

      setJobs(updatedJobs);
      localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

      if (detailedJobCard?.id === selectedJobId) {
        setDetailedJobCard({
          ...detailedJobCard,
          panels: updatedPanels,
        });
      }
    }
  };

  const updatePanelRepairCost = (panelId, newCost) => {
    const updatedPanels = panels.map((panel) =>
      panel.id === panelId
        ? {
            ...panel,
            customRepairCost: newCost,
          }
        : panel,
    );

    setPanels(updatedPanels);

    if (selectedJobId) {
      const updatedJobs = jobs.map((job) =>
        job.id === selectedJobId
          ? {
              ...job,
              panels: updatedPanels,
            }
          : job,
      );

      setJobs(updatedJobs);
      localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

      if (detailedJobCard?.id === selectedJobId) {
        setDetailedJobCard({
          ...detailedJobCard,
          panels: updatedPanels,
        });
      }
    }
  };

  const updatePanelTechnician = (panelId, technician) => {
    const updatedPanels = panels.map((panel) =>
      panel.id === panelId
        ? {
            ...panel,
            assignedTech: technician,
          }
        : panel,
    );

    setPanels(updatedPanels);

    if (selectedJobId) {
      const updatedJobs = jobs.map((job) =>
        job.id === selectedJobId
          ? {
              ...job,
              panels: updatedPanels,
            }
          : job,
      );

      setJobs(updatedJobs);
      localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

      if (detailedJobCard?.id === selectedJobId) {
        setDetailedJobCard({
          ...detailedJobCard,
          panels: updatedPanels,
        });
      }
    }
  };

  const addPanel = (panelName) => {
    const trimmedName = panelName?.trim();

    if (!trimmedName) {
      alert("Please enter a panel name.");
      return false;
    }

    const newPanel = {
      id: `custom-panel-${Date.now()}`,
      name: trimmedName,
      status: "ok",
      assignedTech: "",
      customRepairCost: "",
      isCustom: true,
    };

    const updatedPanels = [...panels, newPanel];

    setPanels(updatedPanels);

    if (selectedJobId) {
      const updatedJobs = jobs.map((j) =>
        j.id === selectedJobId
          ? {
              ...j,
              panels: updatedPanels,
            }
          : j,
      );

      setJobs(updatedJobs);
      localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

      // Keep the Full Job Card view synchronized
      if (detailedJobCard?.id === selectedJobId) {
        setDetailedJobCard({
          ...detailedJobCard,
          panels: updatedPanels,
        });
      }
    }

    setSelectedPanelId(newPanel.id);

    return true;
  };

  const toggleWorkCycleStep = (jobId, stepId) => {
    const updatedJobs = jobs.map((j) => {
      if (j.id !== jobId) return j;

      const currentWorkCycle = j.workCycle || {};

      return {
        ...j,
        workCycle: {
          ...currentWorkCycle,
          [stepId]: !currentWorkCycle[stepId],
        },
      };
    });

    setJobs(updatedJobs);
    localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

    const updatedJob = updatedJobs.find((j) => j.id === jobId);

    if (detailedJobCard && detailedJobCard.id === jobId) {
      setDetailedJobCard(updatedJob);
    }
  };

  // WORKSHOP_PERSISTENT_JOB_STATUS_V1
  const updateJobStatus = async (jobId, newStatus, e) => {
    if (e) e.stopPropagation();

    if (currentUser?.role === "Cashier") {
      return alert("Cashiers cannot alter workshop repair progress.");
    }

    if (!["Manager", "Super User"].includes(currentUser?.role)) {
      return alert("You are not authorized to update Job Card status.");
    }

    try {
      if (newStatus === "In Repair / Workshop") {
        const protectionResponse = await fetch(
          "/api/jobs/repair-protection",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({ jobId })
          }
        );

        const protection = await protectionResponse.json();

        if (!protectionResponse.ok || !protection.success) {
          throw new Error(
            protection.error || "Repair protection failed."
          );
        }
      }

      const response = await fetch("/api/jobs", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          jobId,
          status: newStatus
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to update Job Card status."
        );
      }

      const updatedJobs = jobs.map((job) =>
        job.id === jobId
          ? { ...job, status: result.status }
          : job
      );

      setJobs(updatedJobs);

      localStorage.setItem(
        "autofix_offline_db",
        JSON.stringify(updatedJobs)
      );

      setDetailedJobCard((previous) =>
        previous?.id === jobId
          ? { ...previous, status: result.status }
          : previous
      );

    } catch (error) {
      console.error("Job Card status update:", error);
      alert(error.message || "Job Card status update failed.");
    }
  };

  const togglePaymentStatus = (jobId, e) => {
    // WORKSHOP_LINKED_PAYMENT_PROTECTION_V1
    if (e) e.stopPropagation();

    const targetJob = jobs.find((job) => job.id === jobId);

    if (
      targetJob?.intake_source ||
      targetJob?.customer_id ||
      targetJob?.customerId
    ) {
      alert(
        "Payment status for linked Job Cards is controlled by the Customer Ledger."
      );
      return;
    }

    if (e) e.stopPropagation();
    const updatedJobs = jobs.map((j) => {
      if (j.id === jobId) {
        const nextStatus =
          j.paymentStatus === "Paid"
            ? "Unpaid"
            : j.paymentStatus === "Pending"
              ? "Paid"
              : "Pending";
        return { ...j, paymentStatus: nextStatus };
      }
      return j;
    });
    setJobs(updatedJobs);
    localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

    if (detailedJobCard && detailedJobCard.id === jobId) {
      setDetailedJobCard(updatedJobs.find((j) => j.id === jobId));
    }
  };

  const handleAddPartToJob = (e) => {
    e.preventDefault();
    if (!selectedJobId || !selectedPartId)
      return alert("Please select a vehicle and a spare part.");

    const part = inventory.find((p) => p.id === selectedPartId);
    if (!part) return;

    const qty = parseInt(partQuantity) || 1;
    if (part.stock < qty)
      return alert(`Not enough stock! Only ${part.stock} units available.`);

    const updatedInventory = inventory.map((p) =>
      p.id === selectedPartId ? { ...p, stock: p.stock - qty } : p,
    );
    setInventory(updatedInventory);
    localStorage.setItem(
      "autofix_inventory_db",
      JSON.stringify(updatedInventory),
    );

    const updatedJobs = jobs.map((j) => {
      if (j.id === selectedJobId) {
        const currentParts = j.parts || [];
        return {
          ...j,
          parts: [
            ...currentParts,
            { name: part.name, qty, price: part.price * qty },
          ],
        };
      }
      return j;
    });
    setJobs(updatedJobs);
    localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

    alert(`Successfully deducted ${qty}x ${part.name} from inventory!`);
    setSelectedPartId("");
    setPartQuantity(1);
  };

  const handlePurchaseOrderSubmit = (e) => {
    e.preventDefault();
    if (currentUser?.role !== "Manager" && currentUser?.role !== "Super User")
      return alert("Restricted to Managers and Super Users.");
    if (!purchaseForm.supplierName)
      return alert("Please enter a supplier name.");

    const part = inventory.find((p) => p.id === purchaseForm.partId);
    if (!part) return;

    const qty = parseInt(purchaseForm.quantity) || 1;
    const cost = parseFloat(purchaseForm.unitCost) || 0;
    const poId = `PO-${Math.floor(1000 + Math.random() * 9000)}`;

    const newPO = {
      id: poId,
      supplier: purchaseForm.supplierName,
      partName: part.name,
      quantity: qty,
      unitCost: cost,
      totalCost: qty * cost,
      date: new Date().toLocaleDateString(),
    };

    const updatedInventory = inventory.map((p) =>
      p.id === purchaseForm.partId
        ? { ...p, stock: p.stock + qty, costPrice: cost }
        : p,
    );
    setInventory(updatedInventory);
    localStorage.setItem(
      "autofix_inventory_db",
      JSON.stringify(updatedInventory),
    );

    const updatedPOs = [newPO, ...purchaseOrders];
    setPurchaseOrders(updatedPOs);
    localStorage.setItem(
      "autofix_purchase_orders_db",
      JSON.stringify(updatedPOs),
    );

    alert(`Purchase Order ${poId} logged successfully!`);
    setPurchaseForm({
      supplierName: "",
      partId: "parts-1",
      quantity: 10,
      unitCost: 50,
    });
  };

  const handleIntakeSubmit = async (e) => {
    e.preventDefault();

    if (!formData.owner || !formData.plate || !formData.model)
      return alert("Please fill in required fields.");

    const uniqueId = `JOB-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();

    const newJob = {
      createdAt: now.toISOString(),
      id: uniqueId,
      owner: formData.owner,
      phone: formData.phone || "N/A",
      email: formData.email || "",
      company: formData.company || "",
      make: formData.make || "",
      year: formData.year || "",
      color: formData.color || "",
      model: formData.model,
      plate: formData.plate.toUpperCase(),
      status: formData.status,
      paymentStatus: formData.paymentStatus,
      issue: formData.issue || "General Service & Inspection",
      date: now.toLocaleDateString(),
      intakeDate: now.toLocaleDateString(),
      intakeTime: now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      panels: panels,
      parts: [],
      electricalItems: electricalItems || [],
      mechanicalItems: mechanicalItems || [],
    };

    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: newJob.id,
          owner: newJob.owner,
          phone: newJob.phone,
          model: newJob.model,
          plate: newJob.plate,
          status: newJob.status,
          issue: newJob.issue,
          date: newJob.date,
          panels: newJob.panels,
          email: newJob.email,
          company: newJob.company,
          make: newJob.make,
          year: newJob.year,
          color: newJob.color,
          payment_status: newJob.paymentStatus,
          intake_date: newJob.intakeDate,
          intake_time: newJob.intakeTime,
          parts: newJob.parts,
          electrical_items: newJob.electricalItems,
          mechanical_items: newJob.mechanicalItems,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.details || "Failed to save job");
      }

      const savedJob = await response.json();

      alert("Job Card Created");

      const updatedJobs = [newJob, ...jobs];
      setJobs(updatedJobs);
      localStorage.setItem("autofix_offline_db", JSON.stringify(updatedJobs));

      setSelectedJobId(null);
      setPanels(
        DEFAULT_PANELS.map((panel) => ({
          ...panel,
          status: "ok",
          assignedTech: "",
          customRepairCost: "",
        })),
      );

      setSelectedPanelId("Front Bumper");
      setIsModalOpen(false);
      localStorage.removeItem("autofix_intake_issue_draft");

      setFormData({
        owner: "",
        phone: "",
        email: "",
        model: "",
        company: "",
        make: "",
        year: "",
        color: "",
        plate: "",
        issue: "",
        status: "Inspection & Body Check",
        paymentStatus: "Unpaid",
      });
    } catch (error) {
      console.error("Failed to save job to Supabase:", error);
      alert(`Failed to save Job Card to database: ${error.message}`);
    }
  };

  const handleDownloadPDF = async () => {
    if (!activeJob) return alert("Please select a vehicle first.");

    const doc = new jsPDF();
    doc.setFontSize(22);
    doc.setTextColor(37, 99, 235);
    doc.text("AutoFix Pro", 14, 20);

    doc.setFontSize(16);
    doc.setTextColor(15, 23, 42);
    doc.text("Official Sales Invoice & Estimate", 14, 30);

    doc.setFontSize(11);
    doc.setTextColor(71, 85, 105);
    doc.text(`Job ID: ${activeJob.id}`, 14, 45);
    doc.text(`Customer Name: ${activeJob.owner}`, 14, 52);
    doc.text(`Phone: ${activeJob.phone}`, 14, 59);

    doc.text(
      `Vehicle: ${activeJob.company || ""} ${activeJob.make || ""} ${activeJob.model} (${activeJob.year || "2023"})`,
      120,
      45,
    );
    doc.text(
      `Plate: ${activeJob.plate} | Color: ${activeJob.color || "N/A"}`,
      120,
      52,
    );
    doc.text(`Payment Status: ${activeJob.paymentStatus || "Unpaid"}`, 120, 59);

    const tableData = [];
    const damagedPanels = (activeJob.panels || panels || []).filter(
      (p) => p.status !== "ok",
    );
    damagedPanels.forEach((p) => {
      const info = getDamageInfo(p.status);
      const techStr = p.assignedTech ? ` (${p.assignedTech})` : "";
      tableData.push([
        p.name,
        `Body Repair - ${info.label}${techStr}`,
        `SAR${info.cost.toFixed(2)}`,
      ]);
    });

    const jobParts = activeJob.parts || [];
    jobParts.forEach((part) => {
      tableData.push([
        part.name,
        `Spare Part (x${part.qty})`,
        `SAR${part.price.toFixed(2)}`,
      ]);
    });

    const panelCost = damagedPanels.reduce(
      (sum, p) => sum + getDamageInfo(p.status).cost,
      0,
    );
    const partsCost = jobParts.reduce((sum, pt) => sum + pt.price, 0);
    const totalCost = panelCost + partsCost;

    tableData.push([
      {
        content: "Total Invoice Amount",
        colSpan: 2,
        styles: { fontStyle: "bold", halign: "right" },
      },
      { content: `SAR${totalCost.toFixed(2)}`, styles: { fontStyle: "bold" } },
    ]);

    autoTable(doc, {
      startY: 75,
      head: [["Item Description", "Category / Details", "Amount"]],
      body:
        tableData.length > 0 ? tableData : [["No items added", "N/A", "SAR0.00"]],
      theme: "striped",
      headStyles: { fillColor: [37, 99, 235] },
    });

    doc.setFontSize(10);
    doc.setTextColor(148, 163, 184);
    doc.text("Customer Signature: _______________________", 14, 260);
    doc.text("Thank you for choosing AutoFix Pro!", 14, 275);
    if (!(await registerInvoiceProtection(activeJob))) {
      return;
    }

    doc.save(`${activeJob.id}_Sales_Invoice.pdf`);
  };

  const selectedPanel = (
    Array.isArray(panels) ? panels : []
  ).find((p) => p.id === selectedPanelId);
  const filteredJobs = jobs.filter(
    (job) =>
      job.owner.toLowerCase().includes(searchTerm.toLowerCase()) ||
      job.plate.toLowerCase().includes(searchTerm.toLowerCase()) ||
      job.id.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const totalVehicles = jobs.length;
  const readyForPickup = jobs.filter(
    (j) => j.status === "Ready for Pickup",
  ).length;
  const totalRevenue = jobs.reduce((acc, job) => {
    const jobDamageCost = (job.panels || []).reduce(
      (sum, p) =>
        sum +
        (p.customRepairCost !== undefined && p.customRepairCost !== ""
          ? Number(p.customRepairCost)
          : Number(getDamageInfo(p.status).cost || 0)),
      0,
    );

    const jobPartsCost = (job.parts || []).reduce(
      (sum, pt) => sum + Number(pt.price || 0),
      0,
    );

    const electricalCost = (job.electricalItems || []).reduce(
      (sum, item) => sum + Number(item.cost || 0),
      0,
    );

    const mechanicalCost = (job.mechanicalItems || []).reduce(
      (sum, item) => sum + Number(item.cost || 0),
      0,
    );

    const subtotal =
      jobDamageCost + jobPartsCost + electricalCost + mechanicalCost;

    const vatAmount = subtotal * 0.15;

    const grandTotal = subtotal + vatAmount;

    return acc + grandTotal;
  }, 0);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white font-bold">
        Checking workshop authentication...
      </div>
    );
  }

  if (authError) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-lg rounded-2xl bg-white p-8 text-center">
          <h1 className="text-xl font-black text-red-700">
            Workshop Authentication Unavailable
          </h1>
          <p className="mt-4 text-slate-700">
            {authError}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-xl bg-blue-600 px-6 py-3 font-bold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (setupStatus === "setup_required") {
    return (
      <SuperUserSetup
        onSetupComplete={() => {
          setSetupStatus("setup_complete");
          setCurrentUser(null);
        }}
      />
    );
  }

  if (setupStatus === "setup_locked") {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-center text-white">
        <div>
          <h1 className="text-2xl font-black">
            Administrator Setup Locked
          </h1>
          <p className="mt-3 text-slate-300">
            Setup is in progress or requires administrator recovery.
          </p>
        </div>
      </div>
    );
  }

  if (setupStatus !== "setup_complete") {
    return null;
  }

  if (!currentUser) {
    return (
      <LoginScreen
        loginInput={loginInput}
        setLoginInput={setLoginInput}
        onSubmit={handleLoginSubmit}
      />
    );
  }

  const odooSidebarScreens = new Set([
    "customer-ledger",
    "customer-statement",
    "new-job-intake",
    "job-cards",
    "customer-records",
    "inventory-list",
    "parts-orders",
    "quotation-records",
    "sales",
    "purchase-records",
    "expense-records",
    "daily-ledger",
    "monthly-ledger",
  ]);

  const renderWithOdooSidebar = (screenContent) => {
    if (!odooSidebarScreens.has(activeScreen)) {
      return screenContent;
    }

    return (
      <OdooModuleLayout onLogout={handleLogout}
        currentUser={currentUser}
        activeScreen={activeScreen}
        setActiveScreen={handleSetActiveScreen}
      >
        {screenContent}
      </OdooModuleLayout>
    );
  };
  // WORKSHOP_STANDALONE_IDENTITY_V1
  const renderWithUserIdentity = (content) => (
    <>
      <div className="print:hidden flex items-center justify-end border-b border-slate-200 bg-white px-4 py-2">
        <LoggedInUser currentUser={currentUser} />
      </div>
      {content}
    </>
  );

  if (activeScreen === "desktop") {
    return (
      <OdooDesktop currentUser={currentUser} setActiveScreen={handleSetActiveScreen} onLogout={handleLogout} />
    );
  }
  if (activeScreen === "invoice" && invoiceJob) {
    return renderWithUserIdentity(
      <div className="min-h-screen bg-slate-100 p-6">
        <div className="max-w-5xl mx-auto">
          <div className="mb-4 flex items-center">
            <button
              type="button"
              onClick={() => {
                setActiveScreen(
                  invoicePreviousScreenRef.current || "job-cards",
                );
                setInvoiceJob(null);
                setIsTaxInvoice(false);
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Monthly Ledger
            </button>
          </div>

          <Invoice
            job={invoiceJob}
            getDamageInfo={getDamageInfo}
            isTaxInvoice={isTaxInvoice}
            onPrint={handleProtectedInvoicePrint}
          />
        </div>
      </div>
    );
  }

  if (activeScreen === "full-job-card" && detailedJobCard) {
    const jobPanels = detailedJobCard.panels || DEFAULT_PANELS;
    const damagedPanelsList = jobPanels.filter((p) => p.status !== "ok");
    const jobPartsList = detailedJobCard.parts || [];

    const repairCost = damagedPanelsList.reduce(
      (sum, p) =>
        sum +
        (p.customRepairCost !== undefined && p.customRepairCost !== ""
          ? Number(p.customRepairCost)
          : getDamageInfo(p.status).cost),
      0,
    );

    const partsCost = jobPartsList.reduce(
      (sum, pt) => sum + Number(pt.price || 0),
      0,
    );

    const electricalCost = (detailedJobCard.electricalItems || []).reduce(
      (sum, item) => sum + Number(item.cost || 0),
      0,
    );

    const mechanicalCost = (detailedJobCard.mechanicalItems || []).reduce(
      (sum, item) => sum + Number(item.cost || 0),
      0,
    );

    const totalJobCost =
      repairCost + partsCost + electricalCost + mechanicalCost;

    const invoiceSubtotal = totalJobCost;
    const invoiceDiscount = 0;
    const invoiceTaxableAmount = invoiceSubtotal - invoiceDiscount;
    const invoiceVatRate = 15;
    const invoiceVatAmount = invoiceTaxableAmount * (invoiceVatRate / 100);
    const invoiceGrandTotal = invoiceTaxableAmount + invoiceVatAmount;

    const currentPayStatus = detailedJobCard.paymentStatus || "Unpaid";
    const payStatusColor =
      currentPayStatus === "Paid"
        ? "bg-emerald-100 text-emerald-900 border-emerald-300"
        : currentPayStatus === "Pending"
          ? "bg-amber-100 text-amber-900 border-amber-300"
          : "bg-rose-100 text-rose-900 border-rose-300";

    const assignedTechsSet = new Set(
      damagedPanelsList.map((p) => p.assignedTech).filter(Boolean),
    );
    const assignedTechsList = Array.from(assignedTechsSet);

    return renderWithUserIdentity(
      <div className="min-h-screen bg-slate-100 text-slate-800 pb-12">
        <header className="bg-slate-900 text-white sticky top-0 z-50 shadow-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16 gap-4">
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setActiveScreen("job-cards")}
                  className="bg-slate-800 hover:bg-slate-700 p-2 rounded-lg text-white flex items-center space-x-1 text-xs font-bold border border-slate-700"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Job Cards</span>
                </button>
                <div>
                  <h1 className="font-bold text-lg leading-tight">
                    Job Card Report: {detailedJobCard.id}
                  </h1>
                  <p className="text-xs text-slate-400">
                    Complete Vehicle & Repair Specifications
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={(e) => handleOpenSmsModal(detailedJobCard, e)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 shadow transition-colors"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>SMS / WhatsApp</span>
                </button>
                <span className="text-xs font-bold bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700 text-emerald-400">
                  {detailedJobCard.status}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          {/* WORKSHOP_JOB_FINANCIAL_UI_V1 */}
          {(
            detailedJobCard.intake_source ||
            detailedJobCard.customer_id ||
            detailedJobCard.customerId
          ) ? (
            <JobFinancialSummary
              key={detailedJobCard.id}
              jobId={detailedJobCard.id}
              currentRepairCost={totalJobCost}
            />
          ) : (
<div className="print:hidden bg-white rounded-2xl border border-slate-300 p-6 shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="bg-blue-100 p-3 rounded-xl text-blue-700">
                <CreditCard className="w-6 h-6" />
              </div>

              <div>
                <p className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                  Payment Status
                </p>

                <div className="flex items-center gap-2 mt-1">
                  <span
                    className={`text-xs font-black px-3 py-1 rounded-full uppercase border shadow-sm ${payStatusColor}`}
                  >
                    {currentPayStatus}
                  </span>

                  <button
                    onClick={() => togglePaymentStatus(detailedJobCard.id)}
                    className="text-xs font-bold text-blue-700 hover:underline bg-slate-100 px-3 py-1 rounded-lg border border-slate-300"
                  >
                    Toggle Payment Status
                  </button>
                </div>
              </div>
            </div>

            <div className="text-right">
              <p className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                Current Repair Cost (Excl. VAT)
              </p>

              <h3 className="text-3xl font-black text-slate-900">
                SAR {totalJobCost.toFixed(2)}
              </h3>
            </div>
          </div>
          )}

          {/* --- JOB CARD HEADER --- */}
          <div className="bg-white rounded-2xl border border-slate-300 p-6 shadow-md">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-5">
              <div>
                <p className="text-xs font-extrabold text-blue-600 uppercase tracking-widest">
                  Job Card
                </p>
                <h2 className="text-2xl font-black text-slate-900">
                  {detailedJobCard.id}
                </h2>
              </div>

              <div className="text-right">
                <p className="text-xs font-extrabold text-slate-400 uppercase">
                  Date & Time
                </p>
                <p className="text-sm font-black text-slate-900">
                  {detailedJobCard.intakeDate || detailedJobCard.date || ""}
                </p>
                <p className="text-sm font-bold text-slate-600">
                  {detailedJobCard.intakeTime || ""}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Customer Name
                </span>
                <p className="text-base font-black text-slate-900 mt-1">
                  {detailedJobCard.owner || ""}
                </p>
              </div>

              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Customer Mobile
                </span>
                <p className="text-base font-black text-slate-900 mt-1">
                  {detailedJobCard.phone || ""}
                </p>
              </div>

              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Customer Email
                </span>
                <p className="text-base font-black text-slate-900 mt-1 break-all">
                  {detailedJobCard.email || "N/A"}
                </p>
              </div>

              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Car Make / Brand
                </span>
                <p className="text-base font-black text-slate-900 mt-1">
                  {detailedJobCard.make || "N/A"}
                </p>
              </div>

              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Model
                </span>
                <p className="text-base font-black text-slate-900 mt-1">
                  {detailedJobCard.model || "N/A"}
                </p>
              </div>

              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Model Year
                </span>
                <p className="text-base font-black text-slate-900 mt-1">
                  {detailedJobCard.year || ""}
                </p>
              </div>

              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Car No.
                </span>
                <p className="text-base font-mono font-black text-blue-700 mt-1">
                  {detailedJobCard.plate || ""}
                </p>
              </div>

              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Car Color
                </span>
                <p className="text-base font-black text-slate-900 mt-1">
                  {detailedJobCard.color || ""}
                </p>
              </div>

              <div>
                <span className="text-xs font-extrabold text-slate-400 uppercase">
                  Initial Status
                </span>
                <p className="text-base font-black text-slate-900 mt-1">
                  {detailedJobCard.status || ""}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-300 p-6 shadow-sm">
            <div className="flex items-center space-x-2 mb-4 border-b border-slate-200 pb-3">
              <ShieldAlert className="w-5 h-5 text-amber-500" />
              <h3 className="font-extrabold text-base text-slate-900">
                Repairs & Bodywork Required ({damagedPanelsList.length} Panels)
              </h3>
            </div>
            {damagedPanelsList.length === 0 ? (
              <p className="text-xs font-bold text-slate-500 py-3">
                No body damages reported. Clean inspection.
              </p>
            ) : (
              <div className="space-y-2">
                {damagedPanelsList.map((p) => {
                  const info = getDamageInfo(p.status);
                  return (
                    <div
                      key={p.id}
                      className="flex justify-between items-center bg-slate-50 border border-slate-200 p-3 rounded-xl"
                    >
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-900">
                          {p.name}
                        </h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded uppercase border ${info.uiColor}`}
                          >
                            {info.label}
                          </span>
                          {p.assignedTech && (
                            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                              Tech: {p.assignedTech}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-black text-slate-900">
                        SAR
                        {(p.customRepairCost !== undefined &&
                        p.customRepairCost !== ""
                          ? Number(p.customRepairCost)
                          : info.cost
                        ).toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* --- ELECTRICAL PANEL --- */}
          <div className="bg-white rounded-2xl border border-slate-300 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4 border-b border-slate-200 pb-3">
              <h3 className="font-extrabold text-base text-slate-900">
                Electrical Panel
              </h3>
            </div>

            {(detailedJobCard?.electricalItems || []).length === 0 ? (
              <p className="text-sm text-slate-500">
                No electrical items confirmed.
              </p>
            ) : (
              <div className="space-y-3">
                {(detailedJobCard?.electricalItems || []).map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-500">
                        Serial / Item No.
                      </p>
                      <p className="font-semibold text-slate-900">
                        {item.itemNo}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-500">
                        Part Name
                      </p>
                      <p className="font-semibold text-slate-900">
                        {item.partName}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-500">
                        Fault / Description
                      </p>
                      <p className="font-semibold text-slate-900">
                        {item.description}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-500">Cost</p>
                      <p className="font-semibold text-slate-900">
                        {Number(item.cost || 0).toFixed(2)} SAR
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* --- MECHANICAL PANEL --- */}
          <div className="bg-white rounded-2xl border border-slate-300 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4 border-b border-slate-200 pb-3">
              <h3 className="font-extrabold text-base text-slate-900">
                Mechanical Panel
              </h3>
            </div>

            {(detailedJobCard?.mechanicalItems || []).length === 0 ? (
              <p className="text-sm text-slate-500">
                No mechanical items confirmed.
              </p>
            ) : (
              <div className="space-y-3">
                {(detailedJobCard?.mechanicalItems || []).map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-500">
                        Serial / Item No.
                      </p>
                      <p className="font-semibold text-slate-900">
                        {item.itemNo}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-500">
                        Part Name
                      </p>
                      <p className="font-semibold text-slate-900">
                        {item.partName}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-500">
                        Fault / Description
                      </p>
                      <p className="font-semibold text-slate-900">
                        {item.description}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-500">Cost</p>
                      <p className="font-semibold text-slate-900">
                        {Number(item.cost || 0).toFixed(2)} SAR
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* --- WORK CYCLE --- */}
          <div className="bg-white rounded-2xl border border-slate-300 p-6 shadow-sm">
            <div className="flex items-center space-x-2 mb-4 border-b border-slate-200 pb-3">
              <CheckCircle2 className="w-5 h-5 text-blue-600" />
              <h3 className="font-extrabold text-base text-slate-900">
                Work Cycle
              </h3>
            </div>

            <div className="space-y-2">
              {/* CW_JOB_DELIVERY_INDICATOR_V1 */}
              {detailedJobCard.delivered_at && (
                <div className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4">
                  <div className="text-lg font-black text-emerald-800">
                    Vehicle Delivered
                  </div>
                  <div className="mt-1 text-sm font-semibold text-emerald-700">
                    {new Date(detailedJobCard.delivered_at).toLocaleString(
                      "en-GB",
                      { timeZone: "Asia/Riyadh" }
                    )}
                  </div>
                  <div className="mt-2 text-xs text-emerald-700">
                    Vehicle delivery has been confirmed.
                  </div>
                </div>
              )}

              {WORK_CYCLE_STEPS.map((step, index) => {
                const isCompleted =
                  detailedJobCard.workCycle?.[step.id] || false;

                return (
                  <label
                    key={step.id}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      isCompleted
                        ? "bg-emerald-50 border-emerald-300"
                        : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isCompleted}
                      onChange={() =>
                        toggleWorkCycleStep(detailedJobCard.id, step.id)
                      }
                      className="w-5 h-5 accent-blue-600 cursor-pointer"
                    />

                    <span
                      className={`text-sm font-extrabold ${
                        isCompleted ? "text-emerald-900" : "text-slate-900"
                      }`}
                    >
                      {index + 1}. {step.label}
                    </span>

                    {isCompleted && (
                      <span className="ml-auto text-xs font-black text-emerald-700 uppercase">
                        Completed
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-300 p-6 shadow-sm">
            <div className="flex items-center space-x-2 mb-4 border-b border-slate-200 pb-3">
              <UserCheck className="w-5 h-5 text-indigo-600" />
              <h3 className="font-extrabold text-base text-slate-900">
                Assigned Technician & Labor Team
              </h3>
            </div>
            {assignedTechsList.length === 0 ? (
              <p className="text-xs font-bold text-slate-500 py-2">
                No individual technicians assigned to panels yet.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {assignedTechsList.map((tech, idx) => (
                  <span
                    key={idx}
                    className="bg-indigo-50 text-indigo-900 border border-indigo-200 font-extrabold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-indigo-600" /> {tech}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-300 p-6 shadow-sm">
            <div className="flex items-center space-x-2 mb-4 border-b border-slate-200 pb-3">
              <Package className="w-5 h-5 text-blue-600" />
              <h3 className="font-extrabold text-base text-slate-900">
                Required Materials & Spare Parts ({jobPartsList.length})
              </h3>
            </div>
            {jobPartsList.length === 0 ? (
              <p className="text-xs font-bold text-slate-500 py-3">
                No spare parts deducted for this job yet.
              </p>
            ) : (
              <div className="space-y-2">
                {jobPartsList.map((pt, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between items-center bg-blue-50/50 border border-blue-200 p-3 rounded-xl"
                  >
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">
                        {pt.name}
                      </h4>
                      <p className="text-xs font-bold text-blue-700">
                        Quantity Required: x{pt.qty}
                      </p>
                    </div>
                    <span className="font-black text-slate-900">
                      SAR{pt.price.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* --- JOB NOTES --- */}
          <div className="bg-white rounded-2xl border border-slate-300 p-6 shadow-sm">
            <div className="flex items-center space-x-2 mb-4 border-b border-slate-200 pb-3">
              <MessageSquare className="w-5 h-5 text-blue-600" />
              <h3 className="font-extrabold text-base text-slate-900">
                Job Notes / Reported Issue
              </h3>
            </div>

            <p className="text-sm font-semibold leading-6 text-slate-700 whitespace-pre-wrap">
              {detailedJobCard.issue || "No job notes recorded."}
            </p>
          </div>
        </main>

        <SmsNotificationModal
          isSmsModalOpen={isSmsModalOpen}
          smsJobData={smsJobData}
          generateSmsText={generateSmsText}
          setIsSmsModalOpen={setIsSmsModalOpen}
        />
      </div>
    );
  }

  // WORKSHOP_INTAKE_MODULE_V1

  if (activeScreen === "workshop-intake") {
    return (
      <OdooModuleLayout onLogout={handleLogout}
        currentUser={currentUser}
        activeScreen="workshop-intake"
        setActiveScreen={handleSetActiveScreen}
      >
        <IntakeModule currentUser={currentUser}
          setActiveScreen={handleSetActiveScreen}
        />
      </OdooModuleLayout>
    );
  }

  // CW_VEHICLE_DELIVERY_SCREEN_V1

  if (
    activeScreen === "vehicle-delivery" ||
    activeScreen === "vehicle-delivery-records"
  ) {
    if (!["Super User", "Manager", "Mechanic"].includes(currentUser?.role)) {
      return (
        <div className="p-8">
          <p>Access denied.</p>
          <button onClick={() => handleSetActiveScreen("desktop")}>
            Back to Dashboard
          </button>
        </div>
      );
    }

    return (
      <OdooModuleLayout onLogout={handleLogout}
        currentUser={currentUser}
        activeScreen="workshop-intake"
        setActiveScreen={handleSetActiveScreen}
      >
        <VehicleDelivery
          key={activeScreen}
          recordsMode={activeScreen === "vehicle-delivery-records"}
          setActiveScreen={handleSetActiveScreen}
        />
      </OdooModuleLayout>
    );
  }

  if (activeScreen === "workshop-intake-records") {
    return (
      <OdooModuleLayout onLogout={handleLogout}
        currentUser={currentUser}
        activeScreen="workshop-intake"
        setActiveScreen={handleSetActiveScreen}
      >
        <IntakeRecords
          setActiveScreen={handleSetActiveScreen}
        />
      </OdooModuleLayout>
    );
  }

  if (activeScreen === "workshop-intake-new") {
    return (
      <OdooModuleLayout onLogout={handleLogout}
        currentUser={currentUser}
        activeScreen="workshop-intake"
        setActiveScreen={handleSetActiveScreen}
      >
        <WorkshopIntake
          setActiveScreen={handleSetActiveScreen}
        />
      </OdooModuleLayout>
    );
  }



  if (activeScreen === "new-job-intake") {
    return renderWithOdooSidebar(
      <NewJobIntake
        formData={formData}
        setFormData={handleFormDataChange}
        handleIntakeSubmit={handleIntakeSubmit}
        setActiveScreen={handleSetActiveScreen}
        onElectricalItemsChange={setElectricalItems}
        onMechanicalItemsChange={setMechanicalItems}
        handleConfirmElectricalItem={handleConfirmElectricalItem}
        handleConfirmMechanicalItem={handleConfirmMechanicalItem}
        panels={panels}
        selectedPanelId={selectedPanelId}
        setSelectedPanelId={setSelectedPanelId}
        damageTypes={DAMAGE_TYPES}
        selectedPanel={selectedPanel}
        updatePanelDamage={updatePanelDamage}
        updatePanelRepairCost={updatePanelRepairCost}
        updatePanelTechnician={updatePanelTechnician}
        addPanel={addPanel}
      />
    );
  }

  if (activeScreen === "job-cards") {
    return renderWithOdooSidebar(
      <JobCards
        searchTerm={searchTerm}
        viewMode={viewMode}
        setViewMode={setViewMode}
        isLoading={isLoading}
        filteredJobs={filteredJobs}
        selectedJobId={selectedJobId}
        handleSelectJob={handleSelectJob}
        togglePaymentStatus={togglePaymentStatus}
        handleOpenFullJobCard={handleOpenFullJobCard}
        handleOpenInvoice={handleOpenInvoice}
        handleConfirmElectricalItem={handleConfirmElectricalItem}
        handleConfirmMechanicalItem={handleConfirmMechanicalItem}
        handleOpenSmsModal={handleOpenSmsModal}
        updateJobStatus={updateJobStatus}
        handleDeleteJob={currentUser?.role === "Manager" ? undefined : handleDeleteJob}
        setActiveScreen={handleBackNavigation}
        handleExportJobCardsExcel={handleExportJobCardsExcel}
        handleExportJobCardsPDF={handleExportJobCardsPDF}
        handleExportSalesExcel={handleExportSalesExcel}
        handleExportSalesPDF={handleExportSalesPDF}
      />
    );
  }

  if (activeScreen === "inventory-list") {
    return renderWithOdooSidebar(
      <InventoryList
        inventoryData={PAINT_CHEMICALS_INVENTORY}
        handleExportInventoryExcel={handleExportInventoryExcel}
        handleExportInventoryPDF={handleExportInventoryPDF}
        setActiveScreen={setActiveScreen}
      />
    );
  }

  if (activeScreen === "daily-ledger") {
    return renderWithOdooSidebar(
      <DailyLedger
        jobs={filteredJobs}
        getDamageInfo={getDamageInfo}
        handleOpenInvoice={handleOpenInvoice}
        setActiveScreen={setActiveScreen}
      />
    );
  }

  if (activeScreen === "parts-orders") {
    return renderWithOdooSidebar(
      <PartsOrders
        currentUser={currentUser}
        inventory={inventory}
        activeJob={activeJob}
        selectedPartId={selectedPartId}
        partQuantity={partQuantity}
        purchaseForm={purchaseForm}
        handleAddPartToJob={handleAddPartToJob}
        handlePurchaseOrderSubmit={handlePurchaseOrderSubmit}
        setPartQuantity={setPartQuantity}
        setPurchaseForm={setPurchaseForm}
        setSelectedPartId={setSelectedPartId}
        setActiveScreen={setActiveScreen}
      />
    );
  }

  if (activeScreen === "standalone-sales-invoice-edit") {
    return standaloneInvoiceToEdit ? renderWithUserIdentity(
      <StandaloneSalesInvoice
        key={standaloneInvoiceToEdit.id}
        template={standaloneInvoiceToEdit.template_type}
        initialInvoice={standaloneInvoiceToEdit}
        backScreen="standalone-sales-invoice-records"
        setActiveScreen={setActiveScreen}
      />
    ) : null;
  }

  // CW_CENTRAL_INVOICE_REGISTER_NAV_V1
  if (activeScreen === "central-invoice-register") {
    if (currentUser?.role !== "Super User") {
      return renderWithUserIdentity(
        <div className="p-8 text-center">
          <p className="font-bold text-red-600">
            Access restricted to Super Users.
          </p>
          <button
            onClick={() => setActiveScreen("desktop")}
            className="mt-4 rounded-lg bg-slate-800 px-5 py-2 text-white"
          >
            Desktop Home
          </button>
        </div>
      );
    }

    return (
      <OdooModuleLayout onLogout={handleLogout}
        currentUser={currentUser}
        activeScreen="central-invoice-register"
        setActiveScreen={handleSetActiveScreen}
      >
        <CentralInvoiceRegister />
      </OdooModuleLayout>
    );
  }

  if (activeScreen === "standalone-sales-invoice-records") {
    return renderWithUserIdentity(
      <StandaloneSalesInvoiceRecords
        setActiveScreen={setActiveScreen}
        onEdit={(record) => {
          setStandaloneInvoiceToEdit(record);
          setActiveScreen("standalone-sales-invoice-edit");
        }}
      />
    );
  }
  if (activeScreen === "professional-sales-invoice") {
    return renderWithUserIdentity(
      <StandaloneSalesInvoice
        template="professional"
        setActiveScreen={setActiveScreen}
      />
    );
  }

  if (activeScreen === "partner-workshop-sales-invoice") {
    return renderWithUserIdentity(
      <PartnerWorkshopSalesInvoice
        setActiveScreen={setActiveScreen}
      />
    );
  }
  if (activeScreen === "workshop-sales-invoice") {
    return renderWithUserIdentity(
      <StandaloneSalesInvoice
        template="workshop"
        setActiveScreen={setActiveScreen}
      />
    );
  }
  if (activeScreen === "sales") {
    return renderWithOdooSidebar(<Sales setActiveScreen={setActiveScreen} />);
  }

  if (activeScreen === "purchase") {
    return renderWithUserIdentity(<PurchaseEntry setActiveScreen={setActiveScreen} />);
  }

  if (activeScreen === "purchase-records") {
    return renderWithOdooSidebar(
      <PurchaseRecords
        setActiveScreen={setActiveScreen}
        onEditPurchase={(purchase) => {
          setPurchaseToEdit(purchase);
          setActiveScreen("purchase-edit");
        }}
      />
    );
  }

  if (activeScreen === "purchase-edit") {
    return renderWithUserIdentity(
      <PurchaseEntry
        key={purchaseToEdit?.id}
        setActiveScreen={setActiveScreen}
        purchaseToEdit={purchaseToEdit}
        onCancel={() => {
          setPurchaseToEdit(null);
          setActiveScreen("purchase-records");
        }}
        onSaved={() => {
          setPurchaseToEdit(null);
          setActiveScreen("purchase-records");
        }}
      />
    );
  }

  if (activeScreen === "expense") {
    return renderWithUserIdentity(<ExpenseEntry setActiveScreen={setActiveScreen} />);
  }

  if (activeScreen === "expense-records") {
    return renderWithOdooSidebar(
      <ExpenseRecords
        setActiveScreen={setActiveScreen}
        currentUser={currentUser}
        onEditExpense={(expense) => {
          setExpenseToEdit(expense);
          setActiveScreen("expense-edit");
        }}
      />
    );
  }

  if (activeScreen === "expense-edit") {
    return renderWithUserIdentity(
      <ExpenseEdit
        expense={expenseToEdit}
        currentUser={currentUser}
        onCancel={() => {
          setExpenseToEdit(null);
          setActiveScreen("expense-records");
        }}
        onSaved={() => {
          setExpenseToEdit(null);
          setActiveScreen("expense-records");
        }}
      />
    );
  }

  // WORKSHOP_CUSTOMER_STATEMENT_V1
  if (activeScreen === "customer-statement") {
    return renderWithOdooSidebar(
      <CustomerStatement
        setActiveScreen={handleSetActiveScreen}
      />
    );
  }

  // WORKSHOP_CUSTOMER_LEDGER_V1
  if (activeScreen === "customer-ledger") {
    return renderWithOdooSidebar(
      <CustomerStatement
        setActiveScreen={handleSetActiveScreen}
      />
    );
  }

  if (activeScreen === "monthly-account-statement") {
    return renderWithUserIdentity(<MonthlyAccountStatement setActiveScreen={setActiveScreen} />);
  }

  if (activeScreen === "customer-records") {
    return renderWithOdooSidebar(<CustomerRecords setActiveScreen={setActiveScreen} />);
  }

  if (activeScreen === "quotation") {
    return renderWithUserIdentity(
      <Quotations
        setActiveScreen={setActiveScreen}
        quotationToEdit={quotationToEdit}
      />
    );
  }

  if (activeScreen === "quotation-invoice") {
    const invoiceBackScreen =
      quotationToEdit?.invoice_source_screen || "quotation-records";

    const invoiceBackLabel =
      invoiceBackScreen === "daily-ledger"
        ? "Back to Daily Ledger"
        : invoiceBackScreen === "monthly-ledger"
          ? "Back to Monthly Ledger"
          : "Back to Quotation Records";

    return renderWithUserIdentity(
      <QuotationInvoice
        quotation={quotationToEdit}
        setActiveScreen={setActiveScreen}
        backScreen={invoiceBackScreen}
        backLabel={invoiceBackLabel}
      />
    );
  }

  if (activeScreen === "quotation-records") {
    return renderWithOdooSidebar(
      <QuotationRecords
        currentUser={currentUser}
        setActiveScreen={setActiveScreen}
        onOpenQuotation={(quotation, openInvoice = false) => {
          setQuotationToEdit(quotation);

          if (openInvoice) {
            setActiveScreen("quotation-invoice");
            return;
          }

          setActiveScreen("quotation");
        }}
      />
    );
  }

  if (activeScreen === "monthly-ledger") {
    return renderWithOdooSidebar(
      <MonthlyLedger
        jobs={filteredJobs}
        getDamageInfo={getDamageInfo}
        handleOpenInvoice={handleOpenInvoice}
        setActiveScreen={setActiveScreen}
      />
    );
  }

  if (activeScreen === "daily-ledger") {
    return (
      <DailyLedger
        jobs={filteredJobs}
        getDamageInfo={getDamageInfo}
        handleOpenInvoice={handleOpenInvoice}
        setActiveScreen={setActiveScreen}
      />
    );
  }

  return (
    <>
      <Dashboard
        currentUser={currentUser}
        activeJob={activeJob}
        selectedJobId={selectedJobId}
        panels={panels}
        damageTypes={DAMAGE_TYPES}
        selectedPanelId={selectedPanelId}
        setSelectedPanelId={setSelectedPanelId}
        selectedPanel={selectedPanel}
        updatePanelDamage={updatePanelDamage}
        updatePanelRepairCost={updatePanelRepairCost}
        updatePanelTechnician={updatePanelTechnician}
        addPanel={addPanel}
        filteredJobs={filteredJobs}
        customers={customers}
        inventory={inventory}
        totalVehicles={totalVehicles}
        totalRevenue={totalRevenue}
        readyForPickup={readyForPickup}
        searchTerm={searchTerm}
        viewMode={viewMode}
        partQuantity={partQuantity}
        selectedPartId={selectedPartId}
        purchaseForm={purchaseForm}
        isLoading={isLoading}
        handleAddPartToJob={handleAddPartToJob}
        handleExportJobCardsExcel={handleExportJobCardsExcel}
        handleExportJobCardsPDF={handleExportJobCardsPDF}
        handleExportSalesExcel={handleExportSalesExcel}
        handleExportSalesPDF={handleExportSalesPDF}
        handleLogout={handleLogout}
        handleOpenFullJobCard={handleOpenFullJobCard}
        handleConfirmElectricalItem={handleConfirmElectricalItem}
        handleConfirmMechanicalItem={handleConfirmMechanicalItem}
        handleOpenSmsModal={handleOpenSmsModal}
        isSmsModalOpen={isSmsModalOpen}
        smsJobData={smsJobData}
        generateSmsText={generateSmsText}
        handlePurchaseOrderSubmit={handlePurchaseOrderSubmit}
        handleSelectJob={handleSelectJob}
        togglePaymentStatus={togglePaymentStatus}
        handleDeleteJob={currentUser?.role === "Manager" ? undefined : handleDeleteJob}
        updateJobStatus={updateJobStatus}
        setActiveScreen={handleSetActiveScreen}
        onNewQuotation={() => {
          setQuotationToEdit(null);
          setActiveScreen("quotation");
        }}
        setIsModalOpen={setIsModalOpen}
        setIsSmsModalOpen={setIsSmsModalOpen}
        setIsUserModalOpen={setIsUserModalOpen}
        setPartQuantity={setPartQuantity}
        setPurchaseForm={setPurchaseForm}
        setSearchTerm={setSearchTerm}
        setSelectedPartId={setSelectedPartId}
        setViewMode={setViewMode}
      />

      {isUserModalOpen && currentUser.role === "Super User" && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-300">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-purple-400" />
                <h3 className="font-extrabold text-lg">
                  Super User: System Account Manager
                </h3>
              </div>
              <button
                onClick={() => setIsUserModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              <form
                onSubmit={handleCreateUserSubmit}
                className="bg-purple-50 border border-purple-200 p-4 rounded-xl space-y-3"
              >
                <h4 className="font-extrabold text-xs text-purple-950 uppercase tracking-wider flex items-center gap-1">
                  <UserPlus className="w-4 h-4 text-purple-700" /> Create New
                  Staff Account & Assign Privileges
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Robert Downey"
                      value={newUserForm.name}
                      onChange={(e) =>
                        setNewUserForm({ ...newUserForm, name: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      Login Username *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. robert"
                      value={newUserForm.username}
                      onChange={(e) =>
                        setNewUserForm({
                          ...newUserForm,
                          username: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-600"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">              <div>
                <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                  Staff Email *
                </label>
                <input
                  type="email"
                  required
                  placeholder="staff@example.com"
                  value={newUserForm.email}
                  onChange={(e) =>
                    setNewUserForm({
                      ...newUserForm,
                      email: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                  Login Password *
                </label>
                    <input
                      type="password"
                      required
                      placeholder="Minimum 12 characters" minLength={12}
                      value={newUserForm.pin}
                      onChange={(e) =>
                        setNewUserForm({ ...newUserForm, pin: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      Assign Role / Privilege *
                    </label>
                    <select
                      value={newUserForm.role}
                      onChange={(e) =>
                        setNewUserForm({ ...newUserForm, role: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-purple-600"
                    >
                      <option value="Super User">
                        Super User (Full Control)
                      </option>
                      <option value="Manager">
                        Manager (Workshop Operations)
                      </option>
                      <option value="Mechanic">
                        Mechanic (In-Take Only)
                      </option>
                      <option value="Cashier">
                        Cashier (Intake & Billing)
                      </option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs rounded-lg shadow"
                >
                  Create Account
                </button>
              </form>

              <div>
                <h4 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider mb-2">
                  Existing System Users ({registeredUsers.length})
                </h4>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-100 text-slate-900 uppercase font-black text-[10px]">
                      <tr>
                        <th className="p-3">Name</th>
                        <th className="p-3">Username</th>
                        <th className="p-3">Role / Privileges</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-bold">
                      {registeredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50">
                          <td className="p-3 text-slate-900">
                            {u.name}
                            {!u.is_active && (
                              <span className="ml-2 text-rose-600">
                                (Inactive)
                              </span>
                            )}
                          </td>
                          <td className="p-3 font-mono text-blue-700">
                            {u.username}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] uppercase font-black ${u.role === "Super User" ? "bg-purple-100 text-purple-900 border border-purple-300" : "bg-slate-200 text-slate-800"}`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {u.is_active && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditTarget(u);
                                    setEditUserForm({
                                      name: u.name || "",
                                      username: u.username || "",
                                      email: u.email || "",
                                      role: u.role || "Mechanic",
                                    });
                                  }}
                                  className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-extrabold text-emerald-700 hover:bg-emerald-100"
                                >
                                  Edit
                                </button>
                              )}
                              {u.is_active && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTarget(u);
                                    setResetPassword("");
                                    setResetConfirm("");
                                  }}
                                  className="rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-extrabold text-blue-700 hover:bg-blue-100"
                                >
                                  Reset Password
                                </button>
                              )}
                            {u.username !== "admin" && u.id !== currentUser.id && u.is_active && (
                              <button
                                onClick={() => handleDeleteUser(u.id)}
                                className="text-rose-600 hover:text-rose-800 p-1"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {editTarget && currentUser?.role === "Super User" && (
        <div className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleEditUser}
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div>
              <h3 className="text-xl font-extrabold text-slate-900">
                Edit Staff Account
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Update staff details and assigned role.
              </p>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Full Name *
              </label>
              <input
                type="text"
                required
                maxLength={150}
                value={editUserForm.name}
                onChange={(event) =>
                  setEditUserForm({
                    ...editUserForm,
                    name: event.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-300 p-3 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Login Username *
              </label>
              <input
                type="text"
                required
                maxLength={50}
                pattern="[a-zA-Z0-9_.-]+"
                disabled={editTarget.username === "admin"}
                value={editUserForm.username}
                onChange={(event) =>
                  setEditUserForm({
                    ...editUserForm,
                    username: event.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
              />
              {editTarget.username === "admin" && (
                <p className="mt-1 text-xs text-amber-700">
                  The initial admin username is protected.
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Staff Email *
              </label>
              <input
                type="email"
                required
                maxLength={254}
                value={editUserForm.email}
                onChange={(event) =>
                  setEditUserForm({
                    ...editUserForm,
                    email: event.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-300 p-3 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Assign Role / Privilege *
              </label>
              <select
                required
                disabled={editTarget.username === "admin"}
                value={editUserForm.role}
                onChange={(event) =>
                  setEditUserForm({
                    ...editUserForm,
                    role: event.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="Super User">Super User</option>
                <option value="Manager">Manager</option>
                <option value="Mechanic">Mechanic</option>
                <option value="Cashier">Cashier</option>
              </select>
              {editTarget.username === "admin" && (
                <p className="mt-1 text-xs text-amber-700">
                  The initial admin role is permanently Super User.
                </p>
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={editBusy}
                onClick={() => setEditTarget(null)}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-3 font-bold text-slate-700 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={editBusy}
                className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 font-bold text-white disabled:opacity-50"
              >
                {editBusy ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {resetTarget && currentUser?.role === "Super User" && (
        <div className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPassword}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5"
          >
            <div>
              <h3 className="text-xl font-extrabold text-slate-900">
                Reset Staff Password
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Staff: {resetTarget.name}
              </p>
              <p className="text-sm font-bold text-blue-700">
                Username: {resetTarget.username}
              </p>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                New Password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={resetPassword}
                onChange={(event) => setResetPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-slate-900"
                placeholder="Minimum 12 characters"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Confirm New Password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={resetConfirm}
                onChange={(event) => setResetConfirm(event.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-slate-900"
                placeholder="Repeat new password"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => {
                  setResetTarget(null);
                  setResetPassword("");
                  setResetConfirm("");
                }}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-3 font-bold text-slate-700"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={resetBusy}
                className="flex-1 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50"
              >
                {resetBusy ? "Resetting..." : "Reset Password"}
              </button>
            </div>
          </form>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-300">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Car className="w-5 h-5 text-emerald-400" />
                <h3 className="font-extrabold text-lg">
                  New Vehicle Intake Registration
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleIntakeSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. John Doe"
                    value={formData.owner}
                    onChange={(e) =>
                      setFormData({ ...formData, owner: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-bold text-slate-900 border border-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. +966 5X XXX XXXX"
                    value={formData.phone}
                    onChange={(e) =>
                      setFormData({ ...formData, phone: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-bold text-slate-900 border border-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Customer Email
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. customer@email.com"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData({ ...formData, email: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-bold text-slate-900 border border-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Company
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Toyota"
                    value={formData.company}
                    onChange={(e) =>
                      setFormData({ ...formData, company: e.target.value })
                    }
                    className="w-full px-2 py-2 text-xs font-bold text-slate-900 border border-slate-400 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Make / Model
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Camry"
                    value={formData.model}
                    onChange={(e) =>
                      setFormData({ ...formData, model: e.target.value })
                    }
                    className="w-full px-2 py-2 text-xs font-bold text-slate-900 border border-slate-400 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Year
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 2023"
                    value={formData.year}
                    onChange={(e) =>
                      setFormData({ ...formData, year: e.target.value })
                    }
                    className="w-full px-2 py-2 text-xs font-bold text-slate-900 border border-slate-400 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Car Color *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Pearl White"
                    value={formData.color}
                    onChange={(e) =>
                      setFormData({ ...formData, color: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-bold text-slate-900 border border-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Plate Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. KSA-4092"
                    value={formData.plate}
                    onChange={(e) =>
                      setFormData({ ...formData, plate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-black text-slate-900 border border-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-bold text-slate-900 border border-slate-400 rounded-lg bg-white"
                  >
                    <option value="Inspection & Body Check">
                      Inspection & Body Check
                    </option>
                    <option value="In Repair / Workshop">
                      In Repair / Workshop
                    </option>
                    <option value="Ready for Pickup">Ready for Pickup</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Initial Payment
                  </label>
                  <select
                    value={formData.paymentStatus}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        paymentStatus: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-bold text-slate-900 border border-slate-400 rounded-lg bg-white"
                  >
                    <option value="Unpaid">Unpaid</option>
                    <option value="Pending">Pending</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">
                  Reported Issue / Notes
                </label>
                <textarea
                  rows="2"
                  placeholder="Describe initial complaint..."
                  value={formData.issue}
                  onChange={(e) =>
                    setFormData({ ...formData, issue: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-bold text-slate-900 border border-slate-400 rounded-lg"
                ></textarea>
              </div>
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-extrabold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg shadow"
                >
                  Save Intake Locally
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}













