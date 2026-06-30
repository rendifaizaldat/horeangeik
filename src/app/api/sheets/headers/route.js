import { google } from "googleapis";
import { NextResponse } from "next/server";

export async function POST(request) {
  try {
    const { spreadsheetId, sheetName, googleEmail, googlePrivateKey } =
      await request.json();

    if (!spreadsheetId || !sheetName || !googleEmail || !googlePrivateKey) {
      return NextResponse.json(
        { error: "Parameter otentikasi tidak lengkap." },
        { status: 400 },
      );
    }

    const formattedKey = googlePrivateKey.replace(/\\n/g, "\n");

    const auth = new google.auth.JWT(googleEmail, null, formattedKey, [
      "https://www.googleapis.com/auth/spreadsheets",
    ]);

    const sheets = google.sheets({ version: "v4", auth });
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!1:1`,
    });

    const headers = response.data.values ? response.data.values[0] : [];

    if (headers.length === 0) {
      return NextResponse.json(
        {
          error:
            "Baris pertama (header) kosong. Silakan isi nama kolom terlebih dahulu di Spreadsheet Anda.",
        },
        { status: 400 },
      );
    }

    return NextResponse.json({ headers });
  } catch (error) {
    console.error("Error fetching headers:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data kolom dari sheet." },
      { status: 500 },
    );
  }
}
