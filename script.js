/* =========================================================
   REPORT BBM PER KENDARAAN
   HORIZONTAL DATE MATRIX
   DATA SOURCE: GOOGLE APPS SCRIPT
========================================================= */

const VEHICLE_REPORT_URL =
  "https://script.google.com/macros/s/AKfycbwjtytxeYgaHbdowGoX7FpgBHheFt5jM-jP5N71CUdFgK74PoY68gepkZQx2rvHnRiNUw/exec";

/* =========================================================
   FORMAT ANGKA
========================================================= */

function formatVehicleLiter(value) {
  return Number(value || 0).toLocaleString("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
}

/* =========================================================
   FORMAT TANGGAL - PERBAIKAN TIMEZONE INDONESIA
   MENCEGAH DATA TANGGAL 2 MASUK KE TANGGAL 1
========================================================= */

function vehicleDateKey(value) {
  if (!value) return "";

  // Jika berupa objek Date
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return "";

    return [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, "0"),
      String(value.getDate()).padStart(2, "0")
    ].join("-");
  }

  const str = String(value).trim();

  // FORMAT ISO DENGAN JAM DAN TIMEZONE
  // Contoh: 2026-12-01T17:00:00.000Z
  // Di Indonesia, waktu tersebut adalah 2 Desember pukul 00:00.

  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    const date = new Date(str);

    if (isNaN(date.getTime())) return "";

    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  }

  // FORMAT YYYY-MM-DD TANPA JAM
  // Pertahankan tanggal kalender sebagaimana dikirim API.

  let match = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}`;
  }

  // FORMAT DD/MM/YYYY ATAU DD-MM-YYYY

  match = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);

  if (match) {
    return [
      match[3],
      match[2].padStart(2, "0"),
      match[1].padStart(2, "0")
    ].join("-");
  }

  // FORMAT TANGGAL LAINNYA

  const date = new Date(str);

  if (isNaN(date.getTime())) return "";

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

/* =========================================================
   FORMAT QTY BBM
========================================================= */

function vehicleNumber(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  let str = String(value || "0").trim();

  str = str.replace(/\s/g, "");

  // Format Indonesia: 1.234,56
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(str)) {
    str = str.replace(/\./g, "").replace(",", ".");
  }

  // Format Indonesia tanpa desimal: 1.234
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(str)) {
    str = str.replace(/\./g, "");
  }

  // Format desimal biasa: 12,5
  else {
    str = str.replace(",", ".");
  }

  const number = Number(str);

  return Number.isFinite(number) ? number : 0;
}

/* =========================================================
   ESCAPE HTML
========================================================= */

function escapeVehicleHTML(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      }[char])
  );
}

/* =========================================================
   LOAD REPORT BBM PER KENDARAAN
========================================================= */

async function loadVehicleReport() {
  const header = document.getElementById("vehicleReportHeader");

  const body = document.getElementById("vehicleReportBody");

  const headerTable = document.querySelector(
    "#vehicleReportSection .table-header table"
  );

  const bodyTable = document.getElementById("vehicleReportTable");

  const startInput = document.getElementById("vehicleStartDate");

  const endInput = document.getElementById("vehicleEndDate");

  if (!header || !body || !startInput || !endInput) {
    console.error("Elemen Vehicle Report tidak ditemukan.");
    return;
  }

  /* =====================================================
     LOADING
  ===================================================== */

  header.innerHTML = `
    <th>KENDARAAN</th>
    <th>MEMUAT DATA...</th>
  `;

  body.innerHTML = `
    <tr>
      <td colspan="40" style="padding:25px;text-align:center;">
        ⏳ Mengambil data BBM...
      </td>
    </tr>
  `;

  try {
    /* ===================================================
       AMBIL DATA GOOGLE APPS SCRIPT
    =================================================== */

    const url = VEHICLE_REPORT_URL + "?action=getalldata&t=" + Date.now();

    const response = await fetch(url, {
      method: "GET",
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("HTTP Error: " + response.status);
    }

    const result = await response.json();

    /* ===================================================
       NORMALISASI RESPONSE
    =================================================== */

    let records = [];

    if (Array.isArray(result)) {
      records = result;
    } else if (Array.isArray(result.data)) {
      records = result.data;
    } else if (Array.isArray(result.records)) {
      records = result.records;
    } else if (Array.isArray(result.rows)) {
      records = result.rows;
    }

    if (!records.length) {
      throw new Error("Data report kosong atau format API tidak sesuai.");
    }

    console.log("TOTAL DATA API:", records.length);
    console.log("CONTOH DATA API:", records.slice(0, 5));

    /* ===================================================
       NORMALISASI DATA
    =================================================== */

    const data = records
      .map((item) => ({
        tanggal: vehicleDateKey(item.Date),

        kendaraan: String(item["KRP-Nopol"] || "").trim(),

        qty: vehicleNumber(item["QTY (L)"])
      }))
      .filter((item) => item.tanggal && item.kendaraan);

    if (!data.length) {
      throw new Error("Kolom Date, KRP-Nopol, atau QTY (L) tidak terbaca.");
    }

    /* =========================================================
   FORMAT TANGGAL HEADER REPORT
   CONTOH: 2026-12-01 MENJADI 1/12/2026
========================================================= */

    function formatVehicleHeaderDate(dateKey) {
      if (!dateKey) return "";

      const [year, month, day] = dateKey.split("-");

      return `${Number(day)}/${Number(month)}/${year}`;
    }

    /* ===================================================
       TENTUKAN DEFAULT PERIODE
       AWAL BULAN - AKHIR BULAN
    =================================================== */

    const now = new Date();

    const currentYear = now.getFullYear();

    const currentMonth = now.getMonth() + 1;

    const lastDay = new Date(currentYear, currentMonth, 0).getDate();

    const defaultStart = [
      currentYear,
      String(currentMonth).padStart(2, "0"),
      "01"
    ].join("-");

    const defaultEnd = [
      currentYear,
      String(currentMonth).padStart(2, "0"),
      String(lastDay).padStart(2, "0")
    ].join("-");

    if (!startInput.value) {
      startInput.value = defaultStart;
    }

    if (!endInput.value) {
      endInput.value = defaultEnd;
    }

    const startDate = startInput.value;

    const endDate = endInput.value;

    if (startDate > endDate) {
      throw new Error("Tanggal awal tidak boleh melebihi tanggal akhir.");
    }

    /* ===================================================
       BENTUK DAFTAR TANGGAL LENGKAP
       TERMASUK TANGGAL TANPA TRANSAKSI
    =================================================== */

    const dates = [];

    const [startYear, startMonth, startDay] = startDate.split("-").map(Number);

    const [endYear, endMonth, endDay] = endDate.split("-").map(Number);

    const current = new Date(startYear, startMonth - 1, startDay, 12);

    const last = new Date(endYear, endMonth - 1, endDay, 12);

    while (current <= last) {
      const year = current.getFullYear();

      const month = String(current.getMonth() + 1).padStart(2, "0");

      const day = String(current.getDate()).padStart(2, "0");

      dates.push(`${year}-${month}-${day}`);

      current.setDate(current.getDate() + 1);
    }

    if (!dates.length) {
      throw new Error("Daftar tanggal tidak ditemukan.");
    }

    /* ===================================================
       FILTER DATA BERDASARKAN PERIODE
    =================================================== */

    const filteredData = data.filter((item) => {
      return item.tanggal >= startDate && item.tanggal <= endDate;
    });

    /* ===================================================
       JIKA TIDAK ADA DATA
       TETAP TAMPILKAN HEADER TANGGAL
    =================================================== */

    if (!filteredData.length) {
      header.innerHTML = `
        <th class="vehicle-sticky-col">KENDARAAN</th>

        ${dates
          .map(
            (date) => `
  <th class="vehicle-date-col">
    ${formatVehicleHeaderDate(date)}
  </th>
`
          )
          .join("")}

        <th class="vehicle-total-col">TOTAL (L)</th>
      `;

      body.innerHTML = `
        <tr>
          <td colspan="${dates.length + 2}"
              style="padding:25px;text-align:center;">
            Tidak ada data BBM pada periode ini.
          </td>
        </tr>
      `;

      return;
    }

    /* ===================================================
       KELOMPOKKAN DATA BERDASARKAN KENDARAAN
       DAN TANGGAL
    =================================================== */

    const matrix = Object.create(null);

    filteredData.forEach((item) => {
      if (!matrix[item.kendaraan]) {
        matrix[item.kendaraan] = Object.create(null);
      }

      if (matrix[item.kendaraan][item.tanggal] === undefined) {
        matrix[item.kendaraan][item.tanggal] = 0;
      }

      matrix[item.kendaraan][item.tanggal] += item.qty;
    });

    /* ===================================================
       URUTKAN KENDARAAN
    =================================================== */

    const vehicles = Object.keys(matrix).sort((a, b) =>
      a.localeCompare(b, "id", {
        numeric: true
      })
    );

    /* ===================================================
       GENERATE HEADER HORIZONTAL
    =================================================== */

    const headerHTML = `

      <th class="vehicle-sticky-col">
        KENDARAAN
      </th>

      ${dates
        .map((date) => {
          const day = Number(date.slice(8, 10));

          return `
  <th class="vehicle-date-col">
    ${formatVehicleHeaderDate(date)}
  </th>
`;
        })
        .join("")}

      <th class="vehicle-total-col">
        TOTAL (L)
      </th>

    `;

    header.innerHTML = headerHTML;

    /* ===================================================
       GENERATE BODY TABEL
    =================================================== */

    let grandTotal = 0;

    const bodyHTML = vehicles
      .map((vehicle) => {
        let vehicleTotal = 0;

        const cells = dates
          .map((date) => {
            const qty = matrix[vehicle][date] || 0;

            vehicleTotal += qty;

            return `
          <td class="${qty > 0 ? "vehicle-has-data" : "vehicle-zero"}">

            ${qty > 0 ? formatVehicleLiter(qty) : "–"}

          </td>
        `;
          })
          .join("");

        grandTotal += vehicleTotal;

        return `

        <tr>

          <td class="vehicle-name-cell">
            ${escapeVehicleHTML(vehicle)}
          </td>

          ${cells}

          <td class="vehicle-total-cell">
            ${formatVehicleLiter(vehicleTotal)}
          </td>

        </tr>

      `;
      })
      .join("");

    /* ===================================================
       TOTAL BBM PER TANGGAL
    =================================================== */

    const dailyTotals = dates.map((date) => {
      return vehicles.reduce((sum, vehicle) => {
        return sum + (matrix[vehicle][date] || 0);
      }, 0);
    });

    /* ===================================================
       BARIS TOTAL KESELURUHAN
    =================================================== */

    const totalRow = `

      <tr class="vehicle-grand-total">

        <td>TOTAL BBM</td>

        ${dailyTotals
          .map(
            (total) => `

          <td>
            ${formatVehicleLiter(total)}
          </td>

        `
          )
          .join("")}

        <td>
          ${formatVehicleLiter(grandTotal)}
        </td>

      </tr>

    `;

    body.innerHTML = bodyHTML + totalRow;

   /* ===================================================
   SINKRONISASI LEBAR KOLOM HEADER DAN BODY
=================================================== */

const VEHICLE_COL_WIDTH = 220;
const DATE_COL_WIDTH = 90;
const TOTAL_COL_WIDTH = 105;

// Hitung lebar total tabel berdasarkan jumlah tanggal
const matrixTableWidth =
  VEHICLE_COL_WIDTH +
  (dates.length * DATE_COL_WIDTH) +
  TOTAL_COL_WIDTH;

// Buat colgroup yang identik untuk kedua tabel
const columnGroup = `
  <col style="width:${VEHICLE_COL_WIDTH}px">
  ${dates.map(() => `
    <col style="width:${DATE_COL_WIDTH}px">
  `).join("")}
  <col style="width:${TOTAL_COL_WIDTH}px">
`;
    
    /* ===================================================
   HEADER TABLE - LEBAR DIKUNCI
=================================================== */

if (headerTable) {

  headerTable.style.width = matrixTableWidth + "px";
  headerTable.style.minWidth = matrixTableWidth + "px";
  headerTable.style.maxWidth = "none";
  headerTable.style.tableLayout = "fixed";
  headerTable.style.borderCollapse = "collapse";

  let colgroup = headerTable.querySelector("colgroup");

  if (!colgroup) {
    colgroup = document.createElement("colgroup");
    headerTable.prepend(colgroup);
  }

  colgroup.innerHTML = columnGroup;

}

    /* ===================================================
   BODY TABLE - LEBAR SAMA DENGAN HEADER
=================================================== */

if (bodyTable) {

  bodyTable.style.width = matrixTableWidth + "px";
  bodyTable.style.minWidth = matrixTableWidth + "px";
  bodyTable.style.maxWidth = "none";
  bodyTable.style.tableLayout = "fixed";
  bodyTable.style.borderCollapse = "collapse";

  let colgroup = bodyTable.querySelector("colgroup");

  if (!colgroup) {
    colgroup = document.createElement("colgroup");
    bodyTable.prepend(colgroup);
  }

  colgroup.innerHTML = columnGroup;

  let thead = bodyTable.querySelector("thead");

  if (!thead) {
    thead = document.createElement("thead");
    bodyTable.prepend(thead);
  }

  thead.innerHTML = `
    <tr>${headerHTML}</tr>
  `;

  thead.style.display = "none";

}

    /* ===================================================
       SINKRON SCROLL HORIZONTAL
    =================================================== */

    const headerContainer = document.querySelector(
      "#vehicleReportSection .table-header"
    );

    const bodyContainer = document.querySelector(
      "#vehicleReportSection .table-body"
    );

    if (headerContainer && bodyContainer) {
      headerContainer.style.overflow = "hidden";

      bodyContainer.onscroll = function () {
        headerContainer.scrollLeft = bodyContainer.scrollLeft;
      };
    }

    /* ===================================================
       LOG HASIL REPORT
    =================================================== */

    console.log("====================================");

    console.log("REPORT BBM PER KENDARAAN BERHASIL");

    console.log("Jumlah kendaraan:", vehicles.length);

    console.log("Jumlah tanggal:", dates.length);

    console.log("Tanggal awal:", startDate);

    console.log("Tanggal akhir:", endDate);

    console.log("Total transaksi:", filteredData.length);

    console.log("Total BBM:", grandTotal);

    console.log("====================================");
  } catch (error) {
    console.error("VEHICLE REPORT ERROR:", error);

    header.innerHTML = `
      <th>KENDARAAN</th>
    `;

    body.innerHTML = `

      <tr>

        <td style="
          padding:25px;
          color:#ff9999;
          text-align:center;
        ">

          ⚠️ ${escapeVehicleHTML(error.message)}

        </td>

      </tr>

    `;
  }
}

/* =========================================================
   AUTO REFRESH SAAT FILTER TANGGAL BERUBAH
========================================================= */

document.addEventListener("DOMContentLoaded", function () {
  const startInput = document.getElementById("vehicleStartDate");
  const endInput = document.getElementById("vehicleEndDate");

  // 🔹 TAMBAHKAN BARIS INI UNTUK AUTO-LOAD SAAT HALAMAN DIBUKA
  loadVehicleReport();

  if (startInput) {
    startInput.addEventListener("change", function () {
      if (startInput.value && endInput.value) {
        loadVehicleReport();
      }
    });
  }

  if (endInput) {
    endInput.addEventListener("change", function () {
      if (startInput.value && endInput.value) {
        loadVehicleReport();
      }
    });
  }
});

/* =========================================================
   DOWNLOAD REPORT BBM PER KENDARAAN - EXCELJS
========================================================= */

async function downloadTableAsExcel(tableId, fileName) {
  try {
    const table = document.getElementById(tableId);

    if (!table) {
      throw new Error("Tabel report tidak ditemukan.");
    }

    if (typeof ExcelJS === "undefined") {
      throw new Error("Library ExcelJS belum berhasil dimuat.");
    }

    if (typeof saveAs === "undefined") {
      throw new Error("Library FileSaver belum berhasil dimuat.");
    }

    const body = table.querySelector("tbody");

    if (!body || body.rows.length === 0) {
      throw new Error("Tidak ada data untuk di-download.");
    }

    const workbook = new ExcelJS.Workbook();

    workbook.creator = "Fuel Efficiency Monitoring System";
    workbook.subject = "Report BBM Per Kendaraan";
    workbook.title = "Report BBM Per Kendaraan";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Report BBM", {
      views: [
        {
          state: "frozen",
          xSplit: 1,
          ySplit: 1,
          showGridLines: false
        }
      ]
    });

    /* =====================================================
       AMBIL HEADER TABEL
    ===================================================== */

    let headerRow = table.querySelector("thead tr");

    // Jika thead belum tersedia, ambil header dari tabel atas
    if (!headerRow) {
      headerRow = document.querySelector(
        "#vehicleReportSection .table-header thead tr"
      );
    }

    if (!headerRow) {
      throw new Error("Header tabel tidak ditemukan.");
    }

    /* =====================================================
       KONVERSI ANGKA FORMAT INDONESIA
    ===================================================== */

    function parseExcelNumber(value) {
      const text = String(value || "").trim();

      if (!text || text === "–" || text === "-") {
        return text;
      }

      // Format Indonesia: 1.162,50
      if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(text)) {
        return Number(text.replace(/\./g, "").replace(",", "."));
      }

      // Format Indonesia tanpa desimal: 1.162
      if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) {
        return Number(text.replace(/\./g, ""));
      }

      // Format desimal Indonesia: 12,5
      if (/^-?\d+,\d+$/.test(text)) {
        return Number(text.replace(",", "."));
      }

      // Format angka biasa
      if (/^-?\d+(\.\d+)?$/.test(text)) {
        return Number(text);
      }

      return text;
    }

    /* =====================================================
       AMBIL NILAI CELL
    ===================================================== */

    function getCellValue(cell) {
      const value = cell.innerText.trim();

      return parseExcelNumber(value);
    }

    /* =====================================================
       MASUKKAN HEADER KE EXCEL
    ===================================================== */

    const headers = Array.from(headerRow.querySelectorAll("th, td")).map(
      (cell) => cell.innerText.trim()
    );

    const excelHeader = worksheet.addRow(headers);

    /* =====================================================
       FORMAT HEADER
    ===================================================== */

    excelHeader.height = 30;

    excelHeader.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb: "FF075985"
        }
      };

      cell.font = {
        name: "Arial",
        size: 10,
        bold: true,
        color: {
          argb: "FFFFFFFF"
        }
      };

      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true
      };

      cell.border = {
        top: {
          style: "thin",
          color: { argb: "FF38BDF8" }
        },
        bottom: {
          style: "thin",
          color: { argb: "FF38BDF8" }
        },
        left: {
          style: "thin",
          color: { argb: "FF64748B" }
        },
        right: {
          style: "thin",
          color: { argb: "FF64748B" }
        }
      };
    });

    /* =====================================================
       MASUKKAN DATA BODY
    ===================================================== */

    Array.from(body.rows).forEach((tr, index) => {
      const values = Array.from(tr.querySelectorAll("td, th")).map(
        getCellValue
      );

      if (!values.length) return;

      const row = worksheet.addRow(values);

      row.height = 23;

      row.eachCell((cell) => {
        cell.font = {
          name: "Arial",
          size: 10,
          color: {
            argb: "FF1E293B"
          }
        };

        cell.alignment = {
          horizontal: cell.col === 1 ? "left" : "center",
          vertical: "middle"
        };

        cell.border = {
          bottom: {
            style: "thin",
            color: {
              argb: "FFD1D5DB"
            }
          },
          right: {
            style: "thin",
            color: {
              argb: "FFE2E8F0"
            }
          }
        };

        if (typeof cell.value === "number") {
          cell.numFmt = "#,##0.##";
        }
      });

      /* ===================================================
         WARNA SELANG-SELING
      =================================================== */

      if (index % 2 === 1) {
        row.eachCell((cell) => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: {
              argb: "FFF1F5F9"
            }
          };
        });
      }

      /* ===================================================
         FORMAT BARIS TOTAL BBM
      =================================================== */

      const firstValue = String(values[0] || "")
        .trim()
        .toUpperCase();

      if (firstValue === "TOTAL BBM") {
        row.height = 28;

        row.eachCell((cell) => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: {
              argb: "FF0284C7"
            }
          };

          cell.font = {
            name: "Arial",
            size: 10,
            bold: true,
            color: {
              argb: "FFFFFFFF"
            }
          };

          cell.alignment = {
            horizontal: "center",
            vertical: "middle"
          };
        });
      }
    });

    /* =====================================================
       FORMAT KOLOM
    ===================================================== */

    worksheet.columns.forEach((column, index) => {
      if (index === 0) {
        column.width = 25;
      } else {
        column.width = 13;
      }
    });

    /* =====================================================
       FORMAT KOLOM TOTAL
    ===================================================== */

    const lastColumn = worksheet.columnCount;

    if (lastColumn > 1) {
      worksheet.getColumn(lastColumn).width = 16;

      worksheet.getColumn(lastColumn).eachCell((cell) => {
        if (cell.row > 1) {
          cell.font = {
            name: "Arial",
            size: 10,
            bold: true,
            color: {
              argb: "FF0F172A"
            }
          };
        }
      });
    }

    /* =====================================================
       AUTO FILTER
    ===================================================== */

    worksheet.autoFilter = {
      from: {
        row: 1,
        column: 1
      },
      to: {
        row: worksheet.rowCount,
        column: worksheet.columnCount
      }
    };

    /* =====================================================
       PRINT SETTINGS
    ===================================================== */

    worksheet.pageSetup = {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.5,
        bottom: 0.5,
        header: 0.2,
        footer: 0.2
      }
    };

    /* =====================================================
       DOWNLOAD FILE EXCEL
    ===================================================== */

    const buffer = await workbook.xlsx.writeBuffer();

    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });

    const tanggal = new Date().toISOString().slice(0, 10);

    saveAs(blob, `${fileName}_${tanggal}.xlsx`);

    console.log("Download Excel berhasil.");
  } catch (error) {
    console.error("DOWNLOAD EXCEL ERROR:", error);

    alert("Gagal download Excel: " + error.message);
  }
}