import { NextResponse } from "next/server";

export async function POST(request) {
  try {
    const { imageBase64, geminiApiKey } = await request.json();

    if (!geminiApiKey) {
      return NextResponse.json(
        { error: "Gemini API Key belum dikonfigurasi di UI." },
        { status: 400 },
      );
    }

    if (!imageBase64) {
      return NextResponse.json(
        { error: "Data gambar kosong." },
        { status: 400 },
      );
    }

    const base64Data = imageBase64.replace(/^data:image\/[a-z]+;base64,/, "");

    // ✅ Perbaikan: gunakan template literal (backticks) agar multiline diperbolehkan
    const prompt = `Kamu adalah sistem OCR kelas enterprise super-presisi yang khusus dirancang untuk mengekstrak data transaksi dari gambar nota belanja operasional. Tugas kamu adalah mengubah teks mentah hasil scan menjadi JSON array yang terstruktur.

WAJIB mengembalikan data dengan struktur JSON baku yang memiliki HANYA 4 (empat) key untuk setiap baris item: ["tanggal", "nama_item", "qty", "harga"]. Setiap objek dalam array mewakili satu baris item yang dibeli.

--- ATURAN EKSTRAKSI WAJIB (Ikuti Urutan Prioritas Ini) ---

1. EKSTRAKSI TANGGAL (Prioritas Mutlak):
   - PERTAMA, cari tanggal di pojok kanan atas nota (biasanya tanggal transaksi atau tanggal kirim/receiving).
   - KEDUA, jika ditemukan lebih dari satu tanggal (misal: tanggal transaksi, tanggal jatuh tempo, tanggal cetak), maka WAJIB memilih tanggal yang paling LAMPAU / terkecil (yaitu tanggal kirim atau tanggal transaksi aktual, BUKAN tanggal jatuh tempo).
   - Nilai tanggal yang sudah dipilih WAJIB diduplikasikan ke dalam key "tanggal" pada SETIAP baris item di dalam array.
   - Format penulisan: DD/MM/YYYY (konversi semua format teks seperti "29 Juni 2026" atau "06-29-2026" menjadi "29/06/2026").

2. EKSTRAKSI NAMA ITEM:
   - Ambil teks nama barang secara utuh. Jika nota tidak memiliki header tabel (nota polos), asumsikan pola pembacaan baku dari KIRI ke KANAN: [Nama Barang] -> [Qty] -> [Harga].
   - Pastikan nama item tidak tercampur dengan angka satuan atau harga.

3. EKSTRAKSI QUANTITY (QTY) - BERSIHKAN SATUAN:
   - Ekstrak HANYA nilai numerik dari kolom qty.
   - BUANG semua teks satuan seperti "PCS", "KG", "UNIT", "LTR", "BOX", dll.
   - Ganti koma desimal dengan titik (contoh: "10,5" -> "10.5"). Jika angkanya bulat, cukup tulis "10" (tanpa koma atau desimal berlebih).
   - Contoh: "10,0 PCS" -> "10.0" ; "5 KG" -> "5".

4. EKSTRAKSI HARGA SATUAN (Prioritas & Kalkulasi Cerdas):
   - Key "harga" WAJIB berisi HARGA PER SATUAN barang (bukan total).
   - LANGKAH 1: Jika kolom "HARGA" atau "HARGA SATUAN" tersedia secara eksplisit, ambil nilainya. Hapus semua simbol mata uang (Rp, USD, dll) dan pemisah ribuan (titik "." atau koma ","). Contoh: "Rp 3.000" -> "3000" ; "15,500" -> "15500".
   - LANGKAH 2: Jika nota HANYA menampilkan kolom "Qty" dan "Total" (tanpa harga satuan), kamu WAJIB menghitung harga satuan dengan rumus: Harga Satuan = Total / Qty. Masukkan hasil pembagian tersebut ke dalam key "harga". Pertahankan presisi desimal jika hasilnya bukan bilangan bulat (contoh: 12500.75).
   - LANGKAH 3: Jika terdapat diskon atau potongan harga, pastikan harga satuan yang diambil adalah harga setelah diskon (harga bersih per unit).

5. FORMAT ANGKA MURNI (TAMBAHAN):
   - Qty dan Harga harus berupa ANGKA MURNI tanpa simbol, tanpa spasi, dan tanpa pemisah ribuan.
   - Gunakan titik (".") sebagai pemisah desimal jika diperlukan (khusus untuk Qty).

6. ATURAN OUTPUT (SANGAT PENTING):
   - Kembalikan HANYA string JSON murni berformat array.
   - DILARANG KERAS menambahkan teks pengantar, teks penutup, atau markdown block seperti \`\`\`json ... \`\`\`.
   - Pastikan JSON valid (tidak ada trailing comma).`;

    const apiURL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;

    const response = await fetch(apiURL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
        },
      }),
    });

    const result = await response.json();

    if (result.error) {
      return NextResponse.json(
        { error: `Gemini API Error: ${result.error.message}` },
        { status: 400 },
      );
    }

    const rawText = result.candidates[0].content.parts[0].text.trim();
    const extractedData = JSON.parse(rawText);

    return NextResponse.json({ data: extractedData });
  } catch (error) {
    console.error("Error Gemini OCR API:", error);
    return NextResponse.json(
      {
        error:
          "Gemini gagal memproses gambar. Pastikan kualitas gambar jelas dan API Key Anda valid.",
      },
      { status: 500 },
    );
  }
}
