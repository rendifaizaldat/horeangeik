import "./globals.css";

export const metadata = {
  title: "Smart PWA OCR Ledger",
  description:
    "Ekstraksi otomatis nota pembelian multi-item langsung ke Google Spreadsheet",
  manifest: "/manifest.json", // Bisa ditambahkan file manifest jika ingin di-install full sebagai PWA
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="antialiased bg-slate-50">{children}</body>
    </html>
  );
}
