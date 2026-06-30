import { google } from "googleapis";
import { NextResponse } from "next/server";

// Helper untuk mengubah indeks angka kolom menjadi huruf Excel (0 -> A, 1 -> B, dst)
function getColumnLetter(colIndex) {
  let letter = "";
  while (colIndex > 0) {
    let temp = (colIndex - 1) % 26;
    letter = String.fromCharCode(65 + temp) + letter;
    colIndex = Math.floor((colIndex - temp) / 26);
  }
  return letter;
}

export async function POST(request) {
  try {
    const {
      spreadsheetId,
      sheetName,
      headers,
      reviewData,
      mapping,
      googleEmail,
      googlePrivateKey,
    } = await request.json();

    if (
      !spreadsheetId ||
      !sheetName ||
      !headers ||
      !reviewData ||
      !mapping ||
      !googleEmail ||
      !googlePrivateKey
    ) {
      return NextResponse.json(
        { error: "Data transaksi, otentikasi, atau mapping tidak lengkap." },
        { status: 400 },
      );
    }

    const formattedKey = googlePrivateKey.replace(/\\n/g, "\n");

    const auth = new google.auth.JWT(googleEmail, null, formattedKey, [
      "https://www.googleapis.com/auth/spreadsheets",
    ]);

    const sheets = google.sheets({ version: "v4", auth });

    // Langkah 1: Ambil data matriks sheet saat ini untuk mencari baris kosong
    const sheetDataResponse = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A:Z`,
    });
    const currentRows = sheetDataResponse.data.values || [];

    // Cari tahu kolom mana yang dijadikan acuan "Nama Barang" berdasarkan mapping admin
    const namaItemHeader = mapping["nama_item"];
    const namaItemColIndex = headers.indexOf(namaItemHeader);

    if (namaItemColIndex === -1) {
      return NextResponse.json(
        {
          error: "Kolom acuan Nama Barang belum dipetakan dengan benar di UI.",
        },
        { status: 400 },
      );
    }

    // Langkah 2: Pindai dari baris ke-2 (indeks 1) untuk mencari slot kosong pertama pada kolom Nama Barang
    let firstEmptyRowNumber = currentRows.length + 1; // Default jika semua baris penuh

    // Memindai hingga batas maksimal baris rumus yang disediakan (misal 1000 baris)
    for (let i = 1; i < Math.max(currentRows.length, 1000); i++) {
      const cellValue =
        currentRows[i] && currentRows[i][namaItemColIndex]
          ? currentRows[i][namaItemColIndex].toString().trim()
          : "";

      if (cellValue === "") {
        firstEmptyRowNumber = i + 1;
        break;
      }
    }

    // Langkah 3: Susun Payload batchUpdate untuk mengisi sel secara spesifik per kolom yang di-mapping
    const dataPayload = [];

    reviewData.forEach((rowData, index) => {
      const targetRowNumber = firstEmptyRowNumber + index;

      Object.keys(mapping).forEach((dataKey) => {
        const mappedHeader = mapping[dataKey];

        // Jika kolom tidak di-SKIP/Abaikan, cari posisinya dan buat target koordinat selnya (misal: B2)
        if (mappedHeader && mappedHeader !== "SKIP") {
          const colIndex = headers.indexOf(mappedHeader);
          if (colIndex !== -1) {
            const colLetter = getColumnLetter(colIndex + 1);
            const cellRange = `${sheetName}!${colLetter}${targetRowNumber}`;
            const valueToWrite =
              rowData[dataKey] !== undefined ? rowData[dataKey] : "";

            dataPayload.push({
              range: cellRange,
              values: [[valueToWrite]],
            });
          }
        }
      });
    });

    // Langkah 4: Eksekusi batchUpdate ke Google Sheets API
    // Metode ini hanya akan menimpa sel yang ditarget dan membiarkan sel berumus (COA & Total) tetap utuh
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: dataPayload,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error batch updating data:", error);
    return NextResponse.json(
      { error: "Gagal menyisipkan data ke baris rumus Google Sheets." },
      { status: 500 },
    );
  }
}
