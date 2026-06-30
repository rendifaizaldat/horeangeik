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

    const prompt = `Kamu adalah sistem OCR kelas enterprise khusus nota belanja operasional. Ekstrak data transaksi dari gambar nota yang diberikan ke dalam bentuk JSON array.
Setiap objek di dalam array merepresentasikan satu baris item/barang yang dibeli.
Kamu WAJIB mengembalikan data dengan struktur JSON baku yang memiliki HANYA 4 key berikut untuk setiap baris: ["tanggal", "nama_item", "qty", "harga"].

Aturan Analisis Kritis:
1. Filter Tanggal: Cari tanggal transaksi, nota, atau tanggal kirim (receiving). Jika ada lebih dari satu tanggal (misal tanggal jatuh tempo), SELALU pilih tanggal kirim atau tanggal yang lebih lampau/kecil. Duplikasi nilai tanggal yang terpilih ini ke dalam key "tanggal" pada SETIAP baris item di dalam array. Format penulisan: DD/MM/YYYY.
2. Filter Pola & Nama: Jika mendeteksi nota polos (tanpa header tabel), asumsikan pola pembacaan baku dari kiri ke kanan: Nama Barang -> Qty -> Harga.
3. Filter Kalkulasi (Harga Satuan): Key "harga" ADALAH HARGA SATUAN. Jika nota HANYA menampilkan Qty dan Total (tanpa harga satuan), kamu WAJIB menghitung harga satuan dengan rumus murni: Total / Qty, lalu masukkan hasil baginya ke dalam key "harga".
4. Format Angka: Hapus semua simbol mata uang dan pemisah ribuan (titik/koma). Qty dan harga harus berupa angka murni (contoh: 150000).
5. Kembalikan HANYA string JSON murni berformat array tanpa markdown block \`\`\`json ... \`\`\`.`;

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
