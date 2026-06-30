"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Upload,
  Send,
  RefreshCw,
  Plus,
  Trash2,
  Key,
  Settings,
  ArrowRight,
  HelpCircle,
  Eye,
  EyeOff,
  X,
  ChevronDown,
  Camera,
  Sparkles,
  FileSpreadsheet,
  Zap,
  Layers,
  Menu,
} from "lucide-react";

export default function PwaOcrDashboard() {
  // State Kredensial Dinamis
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [googleEmail, setGoogleEmail] = useState("");
  const [googlePrivateKey, setGooglePrivateKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [activeTabHelp, setActiveTabHelp] = useState("gemini");

  // State Konfigurasi Spreadsheet Target
  const [spreadsheetUrl, setSpreadsheetUrl] = useState("");
  const [spreadsheetId, setSpreadsheetId] = useState("");
  const [sheetNames, setSheetNames] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [headers, setHeaders] = useState([]);

  // State Mapping Dinamis
  const [mapping, setMapping] = useState({
    tanggal: "SKIP",
    nama_item: "SKIP",
    qty: "SKIP",
    harga: "SKIP",
  });

  // State Operasional OCR & Review Table
  const [image, setImage] = useState(null); // untuk preview
  const [processedFile, setProcessedFile] = useState(null); // file hasil preprocessing
  const [previewUrl, setPreviewUrl] = useState(null); // URL preview hasil preprocessing (opsional)
  const [reviewData, setReviewData] = useState([]);

  // State Status Loading & Notifikasi
  const [loadingStep, setLoadingStep] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // UI State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [animateIn, setAnimateIn] = useState(false);
  const fileInputRef = useRef(null);

  // Fixed Internal Data Structure
  const internalDataStructure = [
    { key: "tanggal", label: "Tanggal Transaksi" },
    { key: "nama_item", label: "Nama Barang / Item" },
    { key: "qty", label: "Kuantitas (Qty)" },
    { key: "harga", label: "Harga Satuan" },
  ];

  // ------------------- PREPROCESSING FUNCTION (CLIENT-SIDE) -------------------
  const preprocessImage = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          // Tentukan ukuran maksimal (1200px cukup untuk OCR, bisa disesuaikan)
          const MAX_SIZE = 1200;
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > MAX_SIZE) {
              height = (height * MAX_SIZE) / width;
              width = MAX_SIZE;
            }
          } else {
            if (height > MAX_SIZE) {
              width = (width * MAX_SIZE) / height;
              height = MAX_SIZE;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");

          // Gambar ulang dengan ukuran baru (resize)
          ctx.drawImage(img, 0, 0, width, height);

          // Ambil data pixel untuk grayscale + threshold
          const imageData = ctx.getImageData(0, 0, width, height);
          const data = imageData.data;
          for (let i = 0; i < data.length; i += 4) {
            // Konversi ke grayscale dengan luminance
            const gray = 0.34 * data[i] + 0.5 * data[i + 1] + 0.16 * data[i + 2];
            // Threshold (binarization) untuk kontras tinggi
            const threshold = 128;
            const value = gray > threshold ? 255 : 0;
            data[i] = value;     // R
            data[i + 1] = value; // G
            data[i + 2] = value; // B
            // Alpha (data[i+3]) dibiarkan
          }
          ctx.putImageData(imageData, 0, 0);

          // Ekspor sebagai WebP dengan kualitas 0.7 (kompresi tinggi)
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error("Gagal membuat blob"));
                return;
              }
              const processedFile = new File(
                [blob],
                file.name.replace(/\.[^/.]+$/, ".webp"),
                { type: "image/webp" }
              );
              resolve(processedFile);
            },
            "image/webp",
            0.7
          );
        };
        img.onerror = () => reject(new Error("Gagal memuat gambar"));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error("Gagal membaca file"));
      reader.readAsDataURL(file);
    });
  };
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (typeof window !== "undefined") {
      setGeminiApiKey(localStorage.getItem("ocr_gemini_api_key") || "");
      setGoogleEmail(localStorage.getItem("ocr_google_email") || "");
      setGooglePrivateKey(localStorage.getItem("ocr_google_private_key") || "");
      setSpreadsheetUrl(localStorage.getItem("ocr_spreadsheet_url") || "");
    }
    setTimeout(() => setAnimateIn(true), 100);
  }, []);

  // Auto-dismiss notifications
  useEffect(() => {
    if (successMsg || errorMsg) {
      const timer = setTimeout(() => {
        setSuccessMsg("");
        setErrorMsg("");
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [successMsg, errorMsg]);

  const handleSaveSettings = (e) => {
    e.preventDefault();
    localStorage.setItem("ocr_gemini_api_key", geminiApiKey);
    localStorage.setItem("ocr_google_email", googleEmail);
    localStorage.setItem("ocr_google_private_key", googlePrivateKey);
    localStorage.setItem("ocr_spreadsheet_url", spreadsheetUrl);
    setSuccessMsg("Kredensial parantos disimpen sacara aman.");
    setIsSettingsOpen(false);
    setShowSettings(false);
  };

  const handleConnectSpreadsheet = async (e) => {
    e.preventDefault();
    if (!spreadsheetUrl || !googleEmail || !googlePrivateKey) {
      setErrorMsg(
        "Mangga lengkepan Kredensial Google di Pengaturan API heula."
      );
      return;
    }

    setLoadingStep("init");
    setErrorMsg("");
    setSuccessMsg("");
    setSheetNames([]);
    setSelectedSheet("");
    setHeaders([]);
    setReviewData([]);
    setMapping({
      tanggal: "SKIP",
      nama_item: "SKIP",
      qty: "SKIP",
      harga: "SKIP",
    });

    try {
      const res = await fetch("/api/sheets/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetUrl, googleEmail, googlePrivateKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Aya kasalahan");

      setSpreadsheetId(data.spreadsheetId);
      setSheetNames(data.sheetNames);
      if (data.sheetNames.length > 0) {
        setSelectedSheet(data.sheetNames[0]);
        fetchHeaders(data.spreadsheetId, data.sheetNames[0]);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingStep("");
    }
  };

  const fetchHeaders = async (sid, sname) => {
    setLoadingStep("headers");
    setErrorMsg("");
    try {
      const res = await fetch("/api/sheets/headers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId: sid,
          sheetName: sname,
          googleEmail,
          googlePrivateKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal ngamuat header");

      setHeaders(data.headers);

      const newMap = {
        tanggal: "SKIP",
        nama_item: "SKIP",
        qty: "SKIP",
        harga: "SKIP",
      };
      data.headers.forEach((h) => {
        const lower = h.toLowerCase();
        if (
          lower.includes("tanggal") ||
          lower.includes("date") ||
          lower.includes("tgl")
        )
          newMap.tanggal = h;
        else if (
          lower.includes("nama") ||
          lower.includes("item") ||
          lower.includes("barang")
        )
          newMap.nama_item = h;
        else if (
          lower.includes("qty") ||
          lower.includes("kuantitas") ||
          lower.includes("jumlah")
        )
          newMap.qty = h;
        else if (
          (lower.includes("harga") || lower.includes("price")) &&
          !lower.includes("total")
        )
          newMap.harga = h;
      });
      setMapping(newMap);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingStep("");
    }
  };

  const handleSheetChange = (e) => {
    const name = e.target.value;
    setSelectedSheet(name);
    if (spreadsheetId && name) fetchHeaders(spreadsheetId, name);
  };

  const handleMappingChange = (key, value) => {
    setMapping((prev) => ({ ...prev, [key]: value }));
  };

  // ---------------- HANDLE UPLOAD (dengan preprocessing) ----------------
  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    setErrorMsg("");
    setSuccessMsg("");
    // Reset data sebelumnya
    setProcessedFile(null);
    setPreviewUrl(null);
    setImage(null);
    setReviewData([]);
    if (fileInputRef.current) fileInputRef.current.value = "";

    try {
      // Proses gambar di client
      const processed = await preprocessImage(file);
      setProcessedFile(processed);

      // Buat URL preview dari hasil preprocessing (tampilan grayscale)
      const preview = URL.createObjectURL(processed);
      setPreviewUrl(preview);
      setImage(preview); // untuk ditampilkan di area upload

      // Tampilkan ukuran file setelah kompresi (opsional)
      const sizeKB = (processed.size / 1024).toFixed(1);
      setSuccessMsg(`✅ Gambar siap (${sizeKB} KB) - siap diproses OCR`);
    } catch (err) {
      setErrorMsg("Gagal memproses gambar: " + err.message);
      setImage(null);
      setProcessedFile(null);
      setPreviewUrl(null);
    } finally {
      setIsUploading(false);
    }
  };
  // --------------------------------------------------------------------

  // ---------------- HANDLE OCR (kirim Base64 dari processedFile) ----------------
  const handleProcessOcr = async () => {
    if (!geminiApiKey) {
      setErrorMsg("Mangga lebetkeun Gemini API Key di Pengaturan API.");
      return;
    }
    if (!processedFile) {
      setErrorMsg("Unggah gambar heula.");
      return;
    }

    setLoadingStep("ocr");
    setErrorMsg("");
    setSuccessMsg("");

    try {
      // Baca file hasil preprocessing menjadi Base64
      const reader = new FileReader();
      const base64Promise = new Promise((resolve, reject) => {
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
      });
      reader.readAsDataURL(processedFile);
      const imageBase64 = await base64Promise;

      const res = await fetch("/api/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64, geminiApiKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal ngolah OCR");

      const parsedData = Array.isArray(data.data) ? data.data : [data.data];
      setReviewData(parsedData);
      if (parsedData.length > 0) {
        setSuccessMsg(`✅ ${parsedData.length} item hasil ekstrak!`);
      } else {
        setSuccessMsg("✅ OCR selesai, tapi teu aya data anu kapendak.");
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingStep("");
    }
  };
  // --------------------------------------------------------------------

  const handleCellChange = (rowIndex, key, val) => {
    const updated = [...reviewData];
    updated[rowIndex][key] = val;
    setReviewData(updated);
  };

  const handleAddRow = () => {
    setReviewData([
      ...reviewData,
      { tanggal: "", nama_item: "", qty: "", harga: "" },
    ]);
  };

  const handleRemoveRow = (index) => {
    setReviewData(reviewData.filter((_, i) => i !== index));
  };

  const handleSubmitData = async () => {
    if (reviewData.length === 0) return;
    setLoadingStep("submit");
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/sheets/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId,
          sheetName: selectedSheet,
          headers,
          reviewData,
          mapping,
          googleEmail,
          googlePrivateKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal ngirim data");

      setSuccessMsg(`✅ Data sukses dikirim ka Spreadsheet!`);
      setReviewData([]);
      setImage(null);
      setProcessedFile(null);
      setPreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingStep("");
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const clearImage = () => {
    setImage(null);
    setProcessedFile(null);
    setPreviewUrl(null);
    setReviewData([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setErrorMsg("");
    setSuccessMsg("");
  };

  const hasCredentials = !!(geminiApiKey && googleEmail && googlePrivateKey);
  const isSheetConnected = headers.length > 0;

  // ---------- RENDER ----------
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50/30 font-sans antialiased overflow-x-hidden flex flex-col">
      {/* Animated background blobs */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-indigo-200/30 rounded-full blur-3xl animate-pulse-slow" />
        <div className="absolute top-1/2 -left-40 w-80 h-80 bg-purple-200/20 rounded-full blur-3xl animate-pulse-slower" />
        <div className="absolute -bottom-40 right-20 w-72 h-72 bg-blue-200/20 rounded-full blur-3xl animate-pulse-slowest" />
      </div>

      <div className="flex-1 max-w-6xl mx-auto px-4 py-4 md:py-8 space-y-5 w-full">
        {/* ===== HEADER ===== */}
        <header
          className={`
            relative overflow-hidden rounded-2xl bg-white/80 backdrop-blur-xl
            border border-white/50 shadow-lg shadow-indigo-100/50
            p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4
            transition-all duration-700 ease-out
            ${animateIn ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-6"}
          `}
        >
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-400/10 to-purple-400/10 rounded-full blur-2xl -mr-20 -mt-20 pointer-events-none" />
          <div className="relative z-10 flex items-center gap-4">
            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-indigo-600 to-purple-600 shadow-md shadow-indigo-200 text-white font-bold text-lg tracking-tight select-none">
              RE
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold bg-gradient-to-r from-indigo-700 to-purple-700 bg-clip-text text-transparent tracking-tight">
                Hoream Ngetik
              </h1>
              <p className="text-xs text-slate-400 font-medium tracking-wide">
                ✨ Kerja Cerdas • Waktumu Berharga
              </p>
            </div>
          </div>
          <div className="relative z-10 flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setIsHelpOpen(!isHelpOpen)}
              className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-all duration-200 hover:scale-105 active:scale-95"
              aria-label="Bantuan"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            <button
              onClick={() => setIsSettingsOpen(true)}
              className={`
                px-4 py-2.5 rounded-xl font-medium text-sm
                flex items-center gap-2 transition-all duration-200
                ${
                  hasCredentials
                    ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "bg-amber-50 text-amber-700 hover:bg-amber-100"
                }
                hover:scale-105 active:scale-95
              `}
            >
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">
                {hasCredentials ? "✅ Siap" : "⚙️ Setup"}
              </span>
              <span className="sm:hidden">{hasCredentials ? "✅" : "⚙️"}</span>
            </button>
          </div>
        </header>

        {/* ===== NOTIFICATIONS ===== */}
        {(errorMsg || successMsg) && (
          <div
            className={`
              rounded-xl p-4 flex items-start gap-3 backdrop-blur-md
              transition-all duration-500 ease-out
              ${animateIn ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4"}
              ${
                errorMsg
                  ? "bg-rose-50/90 border border-rose-200/60 text-rose-800"
                  : "bg-emerald-50/90 border border-emerald-200/60 text-emerald-800"
              }
            `}
          >
            <div className="shrink-0 mt-0.5">
              {errorMsg ? (
                <AlertCircle className="w-5 h-5 text-rose-600" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              )}
            </div>
            <p className="text-sm font-medium flex-1">{errorMsg || successMsg}</p>
            <button
              onClick={() => {
                setErrorMsg("");
                setSuccessMsg("");
              }}
              className="shrink-0 p-1 hover:bg-black/5 rounded-lg transition-colors"
            >
              <X className="w-4 h-4 opacity-50" />
            </button>
          </div>
        )}

        {/* ===== HELP PANEL (Collapsible) - BASA SUNDA ===== */}
        {isHelpOpen && (
          <div
            className={`
              rounded-2xl bg-white/90 backdrop-blur-xl border border-white/50
              shadow-lg shadow-indigo-100/30 p-5 space-y-4
              transition-all duration-500 ease-out
              ${animateIn ? "opacity-100 scale-100" : "opacity-0 scale-95"}
            `}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-500" />
                Panduan Setup API (Basa Sunda)
              </h2>
              <button
                onClick={() => setIsHelpOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 border-b border-slate-200/60 pb-2">
              {[
                { id: "gemini", label: "1. Gemini" },
                { id: "google", label: "2. Service Account" },
                { id: "connect", label: "3. Konek Sheet" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTabHelp(tab.id)}
                  className={`
                    px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200
                    ${
                      activeTabHelp === tab.id
                        ? "bg-indigo-600 text-white shadow-sm shadow-indigo-200"
                        : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }
                  `}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="text-sm text-slate-600 leading-relaxed max-h-56 overflow-y-auto pr-1 space-y-2 custom-scroll">
              {activeTabHelp === "gemini" && (
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>
                    Buka{" "}
                    <a
                      href="https://aistudio.google.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 hover:underline font-medium"
                    >
                      Google AI Studio
                    </a>
                    .
                  </li>
                  <li>Asup make akun Google anjeun.</li>
                  <li>
                    Pencét{" "}
                    <strong className="text-slate-800">"Create API Key"</strong>{" "}
                    di kénca luhur.
                  </li>
                  <li>
                    Pencét tombol biru{" "}
                    <strong className="text-slate-800">
                      "Create API key in new project"
                    </strong>
                    .
                  </li>
                  <li>
                    Salin kode{" "}
                    <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs font-mono">
                      AIzaSy...
                    </code>{" "}
                    tuluy tempelkeun ka kolom Pangaturan.
                  </li>
                </ol>
              )}
              {activeTabHelp === "google" && (
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>
                    Buka{" "}
                    <a
                      href="https://console.cloud.google.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 hover:underline font-medium"
                    >
                      Google Cloud Console
                    </a>
                    .
                  </li>
                  <li>
                    Pilarian{" "}
                    <strong className="text-slate-800">
                      "Google Sheets API"
                    </strong>
                    , tuluy{" "}
                    <strong className="text-indigo-600">Aktipkeun (Enable)</strong>
                    .
                  </li>
                  <li>
                    Buka <strong className="text-slate-800">IAM & Admin</strong>{" "}
                    → <strong className="text-slate-800">Service Accounts</strong>.
                  </li>
                  <li>
                    Pencét{" "}
                    <strong className="text-slate-800">
                      Create Service Account
                    </strong>
                    , béré ngaran, tuluy Done.
                  </li>
                  <li>
                    Salin alamat email{" "}
                    <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs font-mono">
                      xxx@project.iam.gserviceaccount.com
                    </code>
                    .
                  </li>
                  <li>
                    Pencét email éta, buka tab{" "}
                    <strong className="text-slate-800">Keys</strong> →{" "}
                    <strong className="text-slate-800">Add Key</strong> →{" "}
                    <strong className="text-slate-800">Create New Key</strong>,
                    pilih <strong className="text-slate-800">JSON</strong>,
                    tuluy Create.
                  </li>
                  <li>
                    Buka file JSON, salin{" "}
                    <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs font-mono">
                      client_email
                    </code>{" "}
                    jeung sakabéh{" "}
                    <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs font-mono">
                      private_key
                    </code>
                    .
                  </li>
                </ol>
              )}
              {activeTabHelp === "connect" && (
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>Buka Google Spreadsheet tujuan.</li>
                  <li>
                    Pencét <strong className="text-slate-800">Share</strong> di
                    belah katuhu luhur.
                  </li>
                  <li>Asupkeun alamat Service Account tina léngkah 2.</li>
                  <li>
                    Robah aksés jadi{" "}
                    <strong className="text-emerald-700">Editor</strong>, tuluy
                    klik Share.
                  </li>
                  <li>Rengse! Spreadsheet siap dipaké.</li>
                </ol>
              )}
            </div>
          </div>
        )}

        {/* ===== STEP 1: CONNECT SPREADSHEET ===== */}
        <section
          className={`
            rounded-2xl bg-white/80 backdrop-blur-xl border border-white/50
            shadow-lg shadow-indigo-100/30 p-5 space-y-4
            transition-all duration-700 delay-100 ease-out
            ${animateIn ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"}
          `}
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-100 text-indigo-600">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">
                1. Target Database
              </h2>
              <p className="text-xs text-slate-400">
                Konek ka Google Spreadsheet
              </p>
            </div>
            {isSheetConnected && (
              <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5" /> Terhubung
              </span>
            )}
          </div>

          <form onSubmit={handleConnectSpreadsheet} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <input
                  type="url"
                  value={spreadsheetUrl}
                  onChange={(e) => setSpreadsheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full text-sm px-4 py-3 rounded-xl border border-slate-200/80 bg-slate-50/80 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-all duration-200"
                  disabled={loadingStep !== ""}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loadingStep !== ""}
                className={`
                  px-5 py-3 rounded-xl font-medium text-sm
                  flex items-center justify-center gap-2
                  transition-all duration-200
                  ${
                    loadingStep === "init"
                      ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                      : "bg-slate-900 text-white hover:bg-slate-800 hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-slate-200"
                  }
                `}
              >
                {loadingStep === "init" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">Muat Sheet</span>
                <span className="sm:hidden">Muat</span>
              </button>
            </div>

            {sheetNames.length > 0 && (
              <div className="flex items-center gap-3">
                <select
                  value={selectedSheet}
                  onChange={handleSheetChange}
                  disabled={loadingStep !== ""}
                  className="flex-1 text-sm px-4 py-3 rounded-xl border border-slate-200/80 bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-all duration-200 appearance-none"
                >
                  {sheetNames.map((name) => (
                    <option key={name} value={name}>
                      📄 {name}
                    </option>
                  ))}
                </select>
                <div className="text-xs text-slate-400 font-medium">
                  {sheetNames.length} sheet
                </div>
              </div>
            )}
          </form>
        </section>

        {/* ===== STEP 2: MAPPING ===== */}
        {isSheetConnected && (
          <section
            className={`
              rounded-2xl bg-gradient-to-br from-indigo-50/80 to-purple-50/80
              backdrop-blur-xl border border-indigo-100/60
              shadow-lg shadow-indigo-100/20 p-5 space-y-4
              transition-all duration-700 delay-200 ease-out
              ${animateIn ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"}
            `}
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-indigo-200/50 text-indigo-700">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-indigo-900">
                  2. Pemetaan Kolom
                </h2>
                <p className="text-xs text-indigo-600/70">
                  Pilih kolom tujuan pikeun tiap field
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {internalDataStructure.map((item) => (
                <div
                  key={item.key}
                  className="bg-white/80 backdrop-blur-sm rounded-xl p-3 border border-indigo-100/60 shadow-sm space-y-1.5 transition-all hover:shadow-md hover:scale-[1.01]"
                >
                  <span className="text-xs font-semibold text-slate-600 block truncate">
                    {item.label}
                  </span>
                  <select
                    value={mapping[item.key]}
                    onChange={(e) =>
                      handleMappingChange(item.key, e.target.value)
                    }
                    className="w-full text-xs p-2 rounded-lg bg-slate-50/80 border border-slate-200/60 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-all appearance-none"
                  >
                    <option value="SKIP" className="text-rose-500 font-medium">
                      ⏭ Skip
                    </option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ===== STEP 3 & 4: UPLOAD + REVIEW ===== */}
        {isSheetConnected && (
          <div
            className={`
              grid grid-cols-1 lg:grid-cols-3 gap-5
              transition-all duration-700 delay-300 ease-out
              ${animateIn ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"}
            `}
          >
            {/* UPLOAD CARD */}
            <div className="lg:col-span-1 rounded-2xl bg-white/80 backdrop-blur-xl border border-white/50 shadow-lg shadow-indigo-100/30 p-5 space-y-4 flex flex-col">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-violet-100 text-violet-600">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800">
                    3. Upload Nota
                  </h2>
                  <p className="text-xs text-slate-400">
                    Poto atawa pilih file
                  </p>
                </div>
              </div>

              <div
                onClick={triggerFileInput}
                className={`
                  relative rounded-xl border-2 border-dashed overflow-hidden
                  transition-all duration-300 cursor-pointer
                  ${
                    image
                      ? "border-indigo-300 bg-indigo-50/30"
                      : "border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/20 bg-slate-50/50"
                  }
                  ${isUploading ? "opacity-60" : ""}
                  min-h-[180px] flex items-center justify-center
                `}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageChange}
                />
                {image ? (
                  <div className="relative w-full p-3">
                    <img
                      src={image}
                      alt="Nota"
                      className="max-h-48 mx-auto rounded-lg shadow-sm object-contain"
                    />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        clearImage();
                      }}
                      className="absolute top-2 right-2 p-1.5 bg-rose-500/90 text-white rounded-full hover:bg-rose-600 transition-colors shadow-md"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center p-6 text-center">
                    <div className="p-3 rounded-full bg-indigo-100 text-indigo-500 mb-2">
                      <Upload className="w-6 h-6" />
                    </div>
                    <span className="text-sm font-medium text-slate-600">
                      {isUploading ? "Ngolah..." : "Ték pikeun unggah"}
                    </span>
                    <span className="text-xs text-slate-400 mt-1">
                      JPG, PNG, atawa poto
                    </span>
                    {processedFile && (
                      <span className="text-xs text-emerald-600 mt-1 font-medium">
                        ✅ { (processedFile.size / 1024).toFixed(1) } KB
                      </span>
                    )}
                  </div>
                )}
              </div>

              <button
                onClick={handleProcessOcr}
                disabled={loadingStep !== "" || !processedFile || isUploading}
                className={`
                  w-full py-3 rounded-xl font-medium text-sm
                  flex items-center justify-center gap-2
                  transition-all duration-200
                  ${
                    !processedFile || loadingStep !== "" || isUploading
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                      : "bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:shadow-lg hover:shadow-indigo-200 hover:scale-[1.02] active:scale-[0.98]"
                  }
                `}
              >
                {loadingStep === "ocr" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Ekstrak Data
              </button>
            </div>

            {/* REVIEW CARD */}
            <div className="lg:col-span-2 rounded-2xl bg-white/80 backdrop-blur-xl border border-white/50 shadow-lg shadow-indigo-100/30 p-5 space-y-4 flex flex-col">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-emerald-100 text-emerald-600">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-800">
                      4. Review Data
                    </h2>
                    <p className="text-xs text-slate-400">
                      {reviewData.length > 0
                        ? `${reviewData.length} item kapendak`
                        : "Teu acan aya data"}
                    </p>
                  </div>
                </div>
                {reviewData.length > 0 && (
                  <button
                    onClick={handleAddRow}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 transition-all duration-200 hover:scale-105 active:scale-95"
                  >
                    <Plus className="w-4 h-4 text-slate-600" />
                  </button>
                )}
              </div>

              {reviewData.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 rounded-xl bg-slate-50/60 border border-slate-200/60">
                  <div className="p-4 rounded-full bg-slate-100 text-slate-300 mb-3">
                    <FileSpreadsheet className="w-8 h-8" />
                  </div>
                  <p className="text-sm text-slate-400 max-w-xs">
                    Hasil OCR bakal muncul di dieu. Unggah nota terus klik
                    "Ekstrak Data".
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200/60 flex-1 custom-scroll">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gradient-to-r from-slate-50 to-indigo-50/50 border-b border-slate-200/60">
                      <tr>
                        {internalDataStructure.map((item) => (
                          <th
                            key={item.key}
                            className="px-3 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider"
                          >
                            {item.label}
                          </th>
                        ))}
                        <th className="px-3 py-3 w-10 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reviewData.map((row, rowIndex) => (
                        <tr
                          key={rowIndex}
                          className="hover:bg-indigo-50/30 transition-colors duration-150 group"
                        >
                          {internalDataStructure.map((item) => (
                            <td key={item.key} className="px-2 py-1.5">
                              <input
                                type="text"
                                className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-transparent hover:border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 bg-transparent focus:bg-white outline-none transition-all duration-200"
                                value={row[item.key] || ""}
                                onChange={(e) =>
                                  handleCellChange(
                                    rowIndex,
                                    item.key,
                                    e.target.value
                                  )
                                }
                                placeholder="..."
                              />
                            </td>
                          ))}
                          <td className="px-2 py-1.5 text-center">
                            <button
                              onClick={() => handleRemoveRow(rowIndex)}
                              className="p-1.5 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-all duration-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {reviewData.length > 0 && (
                <button
                  onClick={handleSubmitData}
                  disabled={loadingStep !== ""}
                  className={`
                    w-full py-3 rounded-xl font-medium text-sm
                    flex items-center justify-center gap-2
                    transition-all duration-200
                    ${
                      loadingStep === "submit"
                        ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                        : "bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:shadow-lg hover:shadow-emerald-200 hover:scale-[1.02] active:scale-[0.98]"
                    }
                  `}
                >
                  {loadingStep === "submit" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Kirim ka Spreadsheet
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ===== FOOTER ===== */}
      <footer className="w-full py-6 mt-8 text-center border-t border-slate-200/50 bg-white/30 backdrop-blur-sm">
        <p className="text-xs text-slate-500 font-medium tracking-wide">
          aplikasi dibuat oleh rendi faizal dat &copy;2026 - beta test
        </p>
      </footer>

      {/* ===== SETTINGS BOTTOM SHEET ===== */}
      {isSettingsOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50 transition-opacity duration-300"
            onClick={() => setIsSettingsOpen(false)}
          />
          <div
            className={`
              fixed inset-x-0 bottom-0 z-50
              transform transition-transform duration-500 ease-out
              ${isSettingsOpen ? "translate-y-0" : "translate-y-full"}
            `}
          >
            <div className="bg-white/95 backdrop-blur-xl rounded-t-3xl shadow-2xl border border-white/50 max-h-[90vh] overflow-y-auto custom-scroll">
              <div className="sticky top-0 bg-white/95 backdrop-blur-xl z-10 rounded-t-3xl px-5 pt-4 pb-3 border-b border-slate-200/60">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-indigo-100 text-indigo-600">
                      <Key className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-800">
                        Pengaturan API
                      </h2>
                      <p className="text-xs text-slate-400">
                        Kredensial disimpen sacara lokal
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setIsSettingsOpen(false)}
                    className="p-2 rounded-xl hover:bg-slate-100 transition-colors"
                  >
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                        Gemini AI Studio API Key
                      </label>
                      <div className="relative">
                        <input
                          type={showKey ? "text" : "password"}
                          value={geminiApiKey}
                          onChange={(e) => setGeminiApiKey(e.target.value)}
                          placeholder="AIzaSy..."
                          className="w-full text-sm px-4 py-3 pr-12 rounded-xl border border-slate-200/80 bg-slate-50/80 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-all duration-200"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey(!showKey)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                        >
                          {showKey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                        Google Service Account Email
                      </label>
                      <input
                        type="email"
                        placeholder="ocr-helper@project.iam.gserviceaccount.com"
                        value={googleEmail}
                        onChange={(e) => setGoogleEmail(e.target.value)}
                        className="w-full text-sm px-4 py-3 rounded-xl border border-slate-200/80 bg-slate-50/80 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-all duration-200"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                        Private Key (JSON)
                      </label>
                      <textarea
                        placeholder="-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC...\n-----END PRIVATE KEY-----"
                        value={googlePrivateKey}
                        onChange={(e) => setGooglePrivateKey(e.target.value)}
                        rows={3}
                        className="w-full text-xs font-mono px-4 py-3 rounded-xl border border-slate-200/80 bg-slate-50/80 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-all duration-200 resize-y"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                        URL Spreadsheet
                      </label>
                      <input
                        type="url"
                        value={spreadsheetUrl}
                        onChange={(e) => setSpreadsheetUrl(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="w-full text-sm px-4 py-3 rounded-xl border border-slate-200/80 bg-slate-50/80 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-all duration-200"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen(false)}
                      className="flex-1 px-4 py-3 rounded-xl font-medium text-sm text-slate-500 hover:bg-slate-100 transition-all duration-200"
                    >
                      Tutup
                    </button>
                    <button
                      type="submit"
                      className="flex-1 px-4 py-3 rounded-xl font-medium text-sm bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:shadow-lg hover:shadow-indigo-200 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                    >
                      💾 Simpen
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Custom scrollbar styles */}
      <style jsx>{`
        .custom-scroll::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }
        .custom-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scroll::-webkit-scrollbar-thumb {
          background: #c4b5fd;
          border-radius: 8px;
        }
        .custom-scroll::-webkit-scrollbar-thumb:hover {
          background: #a78bfa;
        }

        @keyframes pulse-slow {
          0%,
          100% {
            opacity: 0.3;
            transform: scale(1);
          }
          50% {
            opacity: 0.6;
            transform: scale(1.05);
          }
        }
        @keyframes pulse-slower {
          0%,
          100% {
            opacity: 0.2;
            transform: scale(1);
          }
          50% {
            opacity: 0.5;
            transform: scale(1.08);
          }
        }
        @keyframes pulse-slowest {
          0%,
          100% {
            opacity: 0.15;
            transform: scale(1);
          }
          50% {
            opacity: 0.4;
            transform: scale(1.1);
          }
        }
        .animate-pulse-slow {
          animation: pulse-slow 6s ease-in-out infinite;
        }
        .animate-pulse-slower {
          animation: pulse-slower 8s ease-in-out infinite;
        }
        .animate-pulse-slowest {
          animation: pulse-slowest 10s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}
