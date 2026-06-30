import { google } from "googleapis";
import { NextResponse } from "next/server";

function extractSpreadsheetId(url) {
  const matches = url.match(/\/d\/([^/]+)/);
  return matches ? matches[1] : null;
}

export async function POST(request) {
  try {
    const { spreadsheetUrl, googleEmail, googlePrivateKey } =
      await request.json();

    if (!spreadsheetUrl || !googleEmail || !googlePrivateKey) {
      return NextResponse.json(
        {
          error:
            "Kredensial Google Service Account atau URL Sheet tidak lengkap.",
        },
        { status: 400 },
      );
    }

    const spreadsheetId = extractSpreadsheetId(spreadsheetUrl);
    if (!spreadsheetId) {
      return NextResponse.json(
        { error: "Format URL Google Sheets tidak valid." },
        { status: 400 },
      );
    }

    // Mengondisikan format private key dari teks mentah UI
    const formattedKey = googlePrivateKey.replace(/\\n/g, "\n");

    const auth = new google.auth.JWT(googleEmail, null, formattedKey, [
      "https://www.googleapis.com/auth/spreadsheets",
    ]);

    const sheets = google.sheets({ version: "v4", auth });
    const response = await sheets.spreadsheets.get({ spreadsheetId });

    const sheetNames = response.data.sheets.map((s) => s.properties.title);

    return NextResponse.json({ spreadsheetId, sheetNames });
  } catch (error) {
    console.error("Error init sheets:", error);
    return NextResponse.json(
      {
        error:
          "Gagal mengakses Spreadsheet. Pastikan Email Service Account benar, Kunci Privat valid, dan email tersebut sudah di-share ke Spreadsheet sebagai Editor.",
      },
      { status: 500 },
    );
  }
}
