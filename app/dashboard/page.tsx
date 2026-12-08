"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

type VehicleStatus = "AVAILABLE" | "MAINTENANCE" | "NOT AVAILABLE";

interface Vehicle {
  vehicle_id: number;
  vehicle_code: string;
  vehicle_name: string;
  plate_number: string;
  price_per_day: number;
  type_id: number;
  status?: VehicleStatus;
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || "https://duncab-adet.onrender.com";

const STATUS_STORAGE_KEY = "vehicle_status_map";
const DEFAULT_TYPE_ID = 4;

export default function DashboardPage() {
  const router = useRouter();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Form states
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTypeId, setEditingTypeId] = useState<number>(DEFAULT_TYPE_ID);
  const [vehicleCode, setVehicleCode] = useState("");
  const [vehicleName, setVehicleName] = useState("");
  const [plateNumber, setPlateNumber] = useState("");
  const [pricePerDay, setPricePerDay] = useState("");
  const [status, setStatus] = useState<VehicleStatus>("AVAILABLE");

  const getToken = () => {
    if (typeof window === "undefined") return null;
    return (
      localStorage.getItem("access_token") ||
      localStorage.getItem("accessToken") ||
      localStorage.getItem("token") ||
      localStorage.getItem("jwt")
    );
  };

  const getAuthHeaders = () => {
    const token = getToken();
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const getSavedStatusMap = (): Record<string, VehicleStatus> => {
    if (typeof window === "undefined") return {};
    try {
      return JSON.parse(localStorage.getItem(STATUS_STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  };

  const saveVehicleStatus = (key: string, newStatus: VehicleStatus) => {
    if (typeof window === "undefined") return;
    const current = getSavedStatusMap();
    current[key] = newStatus;
    localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(current));
  };

  // 1. READ (GET /vehicle)
  const fetchVehicles = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch(`${API_BASE}/vehicle`, {
        method: "GET",
        headers: getAuthHeaders(),
      });

      if (res.status === 401) {
        localStorage.removeItem("access_token");
        localStorage.removeItem("accessToken");
        router.replace("/login");
        return;
      }

      if (!res.ok) {
        throw new Error(`Failed to fetch vehicles (${res.status})`);
      }

      const data = await res.json();
      const list: Vehicle[] = Array.isArray(data) ? data : data.data || [];
      const statusMap = getSavedStatusMap();

      const merged = list.map((v) => ({
        ...v,
        status:
          v.status ||
          statusMap[String(v.vehicle_id)] ||
          statusMap[v.vehicle_code] ||
          "AVAILABLE",
      }));

      setVehicles(merged);
    } catch (err: any) {
      setError(err.message || "Error loading vehicles.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    fetchVehicles();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setEditingTypeId(DEFAULT_TYPE_ID);
    setVehicleCode("");
    setVehicleName("");
    setPlateNumber("");
    setPricePerDay("");
    setStatus("AVAILABLE");
  };

  // 2. CREATE (POST /vehicle) & 3. UPDATE (PATCH or PUT /vehicle/:id)
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");

    const payload = {
      vehicle_code: vehicleCode,
      vehicle_name: vehicleName,
      plate_number: plateNumber,
      price_per_day: Number(pricePerDay),
      type_id: editingId ? editingTypeId : DEFAULT_TYPE_ID,
    };

    try {
      const url = editingId
        ? `${API_BASE}/vehicle/${editingId}`
        : `${API_BASE}/vehicle`;

      let res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      if (editingId && res.status === 404) {
        res = await fetch(url, {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify(payload),
        });
      }

      if (res.status === 401) {
        localStorage.removeItem("access_token");
        localStorage.removeItem("accessToken");
        router.replace("/login");
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = Array.isArray(errData.message)
          ? errData.message.join(", ")
          : errData.message;
        throw new Error(msg || `Request failed with status ${res.status}`);
      }

      const resData = await res.json().catch(() => ({}));
      const targetId = editingId ?? resData.vehicle_id;
      if (targetId) {
        saveVehicleStatus(String(targetId), status);
      }
      saveVehicleStatus(vehicleCode, status);

      setSuccess(
        editingId
          ? "Vehicle updated successfully!"
          : "Vehicle added successfully!"
      );
      resetForm();
      await fetchVehicles();
    } catch (err: any) {
      setError(err.message || "Failed to save vehicle.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (v: Vehicle) => {
    setEditingId(v.vehicle_id);
    setEditingTypeId(v.type_id || DEFAULT_TYPE_ID);
    setVehicleCode(v.vehicle_code || "");
    setVehicleName(v.vehicle_name || "");
    setPlateNumber(v.plate_number || "");
    setPricePerDay(String(v.price_per_day ?? ""));
    setStatus(v.status || "AVAILABLE");
    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // 4. DELETE (DELETE /vehicle/:id)
  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this vehicle?")) return;

    setError("");
    setSuccess("");
    try {
      const res = await fetch(`${API_BASE}/vehicle/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (res.status === 401) {
        localStorage.removeItem("access_token");
        localStorage.removeItem("accessToken");
        router.replace("/login");
        return;
      }

      if (!res.ok) {
        throw new Error(`Failed to delete vehicle (${res.status})`);
      }

      setSuccess("Vehicle deleted successfully!");
      if (editingId === id) resetForm();
      await fetchVehicles();
    } catch (err: any) {
      setError(err.message || "Error deleting vehicle.");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("accessToken");
    localStorage.removeItem("token");
    localStorage.removeItem("jwt");
    router.replace("/login");
  };

  const getStatusBadgeStyle = (vehicleStatus?: VehicleStatus) => {
    switch (vehicleStatus) {
      case "MAINTENANCE":
        return "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20";
      case "NOT AVAILABLE":
        return "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20";
      default:
        return "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20";
    }
  };

  const availableCount = vehicles.filter(
    (v) => (v.status || "AVAILABLE") === "AVAILABLE"
  ).length;
  const maintenanceCount = vehicles.filter(
    (v) => v.status === "MAINTENANCE"
  ).length;
  const notAvailableCount = vehicles.filter(
    (v) => v.status === "NOT AVAILABLE"
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/40 font-sans antialiased text-slate-900">
      {/* Top Navbar with Custom CarRental System Logo */}
      <nav className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-10 shadow-2xs">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            {/* Custom CarRental System Logo */}
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-slate-900 via-slate-800 to-blue-900 text-white flex items-center justify-center shadow-sm ring-1 ring-slate-900/10">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-6 h-6 text-blue-300"
              >
                <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
                <circle cx="7" cy="17" r="2" />
                <path d="M9 17h6" />
                <circle cx="17" cy="17" r="2" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-tight">
                  CarRental System
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200/70">
                  Fleet Manager
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Monitor vehicle availability, daily rental rates, and fleet operations
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 rounded-lg transition cursor-pointer"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-3.5 h-3.5"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Logout
          </button>
        </div>
      </nav>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 space-y-6">
        {/* Summary Stats with Icons */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white/95 p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Fleet</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {vehicles.length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
              </svg>
            </div>
          </div>

          <div className="bg-white/95 p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-emerald-600">Available</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {availableCount}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>
          </div>

          <div className="bg-white/95 p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-amber-600">Maintenance</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {maintenanceCount}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
            </div>
          </div>

          <div className="bg-white/95 p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-rose-600">Not Available</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {notAvailableCount}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
          </div>
        </section>

        {/* Alerts */}
        {error && (
          <div className="p-4 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="w-4 h-4 shrink-0"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-4 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="w-4 h-4 shrink-0"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{success}</span>
          </div>
        )}

        {/* Create / Update Form */}
        <section className="bg-white/95 p-6 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                {editingId ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="w-3.5 h-3.5"
                  >
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    className="w-3.5 h-3.5"
                  >
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                )}
              </span>
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? "Update Vehicle Record" : "Add New Vehicle"}
              </h2>
            </div>
            {editingId && (
              <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2.5 py-1 rounded-md">
                Editing Mode
              </span>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Vehicle Code
              </label>
              <input
                type="text"
                placeholder="e.g., VH-010"
                value={vehicleCode}
                onChange={(e) => setVehicleCode(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Vehicle Name
              </label>
              <input
                type="text"
                placeholder="e.g., Honda City RS"
                value={vehicleName}
                onChange={(e) => setVehicleName(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Plate Number
              </label>
              <input
                type="text"
                placeholder="e.g., NGQ-2619"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Price Per Day (PHP)
              </label>
              <input
                type="number"
                placeholder="e.g., 2500"
                value={pricePerDay}
                onChange={(e) => setPricePerDay(e.target.value)}
                required
                min="0"
                step="0.01"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Availability Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as VehicleStatus)}
                aria-label="Vehicle Status"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
                <option value="NOT AVAILABLE">NOT AVAILABLE</option>
              </select>
            </div>

            <div className="sm:col-span-2 md:col-span-5 flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-400 transition cursor-pointer"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="w-3.5 h-3.5"
                >
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                  <polyline points="17 21 17 13 7 13 7 21" />
                  <polyline points="7 3 7 8 15 8" />
                </svg>
                {submitting
                  ? "Saving..."
                  : editingId
                  ? "Update Vehicle (PUT)"
                  : "Add Vehicle (POST)"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Data Table (GET + Edit/Delete triggers) */}
        <section className="bg-white/95 rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="w-4 h-4"
                >
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <line x1="3" y1="6" x2="3.01" y2="6" />
                  <line x1="3" y1="12" x2="3.01" y2="12" />
                  <line x1="3" y1="18" x2="3.01" y2="18" />
                </svg>
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Vehicle Fleet List
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {vehicles.length} registered vehicles
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={fetchVehicles}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3.5 h-3.5"
              >
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              Refresh List (GET)
            </button>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading vehicles...
            </div>
          ) : vehicles.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No vehicles found. Add your first vehicle above!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-4 font-semibold">#</th>
                    <th className="py-3.5 px-4 font-semibold">Vehicle Code</th>
                    <th className="py-3.5 px-4 font-semibold">Vehicle Name</th>
                    <th className="py-3.5 px-4 font-semibold">Plate Number</th>
                    <th className="py-3.5 px-4 font-semibold">Price / Day</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vehicles.map((v, index) => (
                    <tr
                      key={v.vehicle_id ?? `row-${index}`}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-medium text-slate-500">
                        {index + 1}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        {v.vehicle_code}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {v.vehicle_name}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-mono text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded">
                          {v.plate_number}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-900">
                        ₱{Number(v.price_per_day ?? 0).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getStatusBadgeStyle(
                            v.status
                          )}`}
                        >
                          {v.status || "AVAILABLE"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2">
                        <button
                          onClick={() => handleEdit(v)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100 transition cursor-pointer"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            className="w-3 h-3"
                          >
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(v.vehicle_id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 rounded-md hover:bg-rose-100 transition cursor-pointer"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            className="w-3 h-3"
                          >
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          </svg>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Developer Credit Footer */}
      <footer className="bg-white/80 border-t border-slate-200/80 mt-12">
        <div className="max-w-6xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-800">
              CarRental System
            </span>
            <span>•</span>
            <span>Fleet &amp; Rental Operations Platform</span>
          </div>
          <p className="text-center sm:text-right">
            Designed &amp; Developed by{" "}
            <span className="font-semibold text-slate-900">
              Justine John H. Duncab
            </span>{" "}
            — Full-Stack Web Developer
          </p>
        </div>
      </footer>
    </div>
  );
}